import os
import uuid
import shutil
import random
import re
from pathlib import Path
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, Query
from sqlalchemy.orm import Session
from sqlalchemy import or_, func, text

from database import get_db
from models import Customer, Transaction
from schemas import CustomerCreate, CustomerDocumentUpdate, CustomerOut
from routers.auth import require_user

router = APIRouter(prefix="/customers", tags=["customers"])

UPLOAD_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "uploads")
os.makedirs(UPLOAD_DIR, exist_ok=True)

DOCUMENT_FIELDS = {
    "aadhaar_front": "aadhaar_doc_path",
    "aadhaar_back": "aadhaar_back_doc_path",
    "pan": "pan_doc_path",
}
UPLOAD_PATH = re.compile(r"/uploads/(?:aadhaar_front|aadhaar_back|pan)_[0-9a-f]{8}\.[a-zA-Z0-9]+")

IDENTITY_FIELDS = {
    "mobile_no": ("Mobile number", r"[6-9][0-9]{9}", "must be a 10-digit Indian mobile number starting with 6–9"),
    "pan_no": ("PAN number", r"[A-Z]{5}[0-9]{4}[A-Z]", "must contain five letters, four digits, and one letter (e.g. ABCDE1234F)"),
    "aadhaar_no": ("Aadhaar number", r"[2-9][0-9]{11}", "must be 12 digits and start with 2–9"),
}


def lock_customer_write(db: Session) -> None:
    # Serialize duplicate checks on existing databases without requiring old data to be renumbered.
    if db.get_bind().dialect.name == "postgresql":
        db.execute(text("SELECT pg_advisory_xact_lock(hashtext('gardner_customer_identity'))"))
    elif db.get_bind().dialect.name == "sqlite":
        db.execute(text("BEGIN IMMEDIATE"))


def validate_customer_identity(db: Session, payload: CustomerCreate, existing: Customer | None = None):
    if not payload.first_name.strip() or not payload.last_name.strip():
        raise HTTPException(status_code=422, detail="First name and last name are required.")
    values = {}
    for field, (label, pattern, instructions) in IDENTITY_FIELDS.items():
        value = (getattr(payload, field) or "").strip().upper() or None
        previous = ((getattr(existing, field) or "").strip().upper() or None) if existing else None
        values[field] = value
        if value is None or (existing and value == previous):
            continue
        if not re.fullmatch(pattern, value):
            raise HTTPException(status_code=422, detail=f"{label} {instructions}.")
        column = getattr(Customer, field)
        matches = db.query(Customer.id).filter(func.upper(func.trim(column)) == value)
        if existing:
            matches = matches.filter(Customer.id != existing.id)
        if matches.first():
            raise HTTPException(status_code=409, detail=f"{label} is already used by another savings account.")
    return values


def delete_unlinked_document(db: Session, path: str | None) -> None:
    if not path or not UPLOAD_PATH.fullmatch(path):
        return
    if db.query(Customer.id).filter(or_(*(getattr(Customer, field) == path for field in DOCUMENT_FIELDS.values()))).first():
        return
    try:
        (Path(UPLOAD_DIR) / Path(path).name).unlink(missing_ok=True)
    except OSError:
        raise HTTPException(status_code=500, detail="The document was removed from the account, but its stored copy could not be deleted.")

def generate_10digit_customer_id(db: Session) -> str:
    """Generate a unique random 10-digit Customer ID (e.g. 5839204192)"""
    for _ in range(100):
        rand_id = str(random.randint(1000000000, 9999999999))
        existing = db.query(Customer).filter(Customer.customer_id == rand_id).first()
        if not existing:
            return rand_id
    return str(random.randint(1000000000, 9999999999))


@router.get("/next-id")
def get_next_customer_id(db: Session = Depends(get_db)):
    next_id = generate_10digit_customer_id(db)
    return {"customer_id": next_id}


@router.post("/upload", dependencies=[Depends(require_user)])
def upload_customer_document(
    file: UploadFile = File(...),
    doc_type: str = Form(...),
):
    """Upload Aadhaar or PAN card scan/image"""
    ext = os.path.splitext(file.filename or "")[1].lower()
    if doc_type not in DOCUMENT_FIELDS:
        raise HTTPException(status_code=422, detail="Select a valid KYC document type.")
    if ext not in {".pdf", ".jpg", ".jpeg", ".png", ".webp", ".gif", ".heic", ".heif", ".bmp", ".tiff", ".tif", ".doc", ".docx"}:
        raise HTTPException(status_code=415, detail="Choose a supported image, PDF, or Word document.")
    unique_filename = f"{doc_type}_{uuid.uuid4().hex[:8]}{ext}"
    file_path = os.path.join(UPLOAD_DIR, unique_filename)

    with open(file_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    relative_url = f"/uploads/{unique_filename}"
    return {"filename": file.filename, "filepath": relative_url}


@router.post("/", response_model=CustomerOut, status_code=201, dependencies=[Depends(require_user)])
def create_customer(payload: CustomerCreate, db: Session = Depends(get_db)):
    lock_customer_write(db)
    identity = validate_customer_identity(db, payload)
    cust_id = payload.customer_id.strip() if payload.customer_id and payload.customer_id.strip() else generate_10digit_customer_id(db)

    # Check for duplicate customer_id
    existing = db.query(Customer).filter(Customer.customer_id == cust_id).first()
    if existing:
        raise HTTPException(status_code=400, detail=f"Customer ID {cust_id} already exists.")

    # Construct full name cleanly
    name_parts = [payload.salutation, payload.first_name, payload.middle_name, payload.last_name]
    full_name = " ".join([p.strip() for p in name_parts if p and p.strip()])

    customer = Customer(
        customer_id=cust_id,
        salutation=payload.salutation or "Mr.",
        first_name=payload.first_name.strip(),
        middle_name=payload.middle_name.strip() if payload.middle_name else None,
        last_name=payload.last_name.strip(),
        full_name=full_name,
        address=payload.address.strip() if payload.address else None,
        aadhaar_doc_path=payload.aadhaar_doc_path,
        aadhaar_back_doc_path=payload.aadhaar_back_doc_path,
        pan_doc_path=payload.pan_doc_path,
        opening_balance=payload.opening_balance or 0,
        status=payload.status or "ACTIVE",
        **identity,
    )

    db.add(customer)
    db.commit()
    db.refresh(customer)
    return customer


@router.get("/", response_model=List[CustomerOut])
def list_customers(
    q: Optional[str] = Query(None, description="Search query by ID, Name, Mobile, Aadhaar, PAN"),
    db: Session = Depends(get_db)
):
    query = db.query(Customer)
    if q and q.strip():
        search = f"%{q.strip()}%"
        query = query.filter(
            or_(
                Customer.customer_id.ilike(search),
                Customer.full_name.ilike(search),
                Customer.first_name.ilike(search),
                Customer.last_name.ilike(search),
                Customer.mobile_no.ilike(search),
                Customer.aadhaar_no.ilike(search),
                Customer.pan_no.ilike(search),
            )
        )
    return query.order_by(Customer.id.desc()).all()


@router.get("/{customer_id}", response_model=CustomerOut)
def get_customer(customer_id: str, db: Session = Depends(get_db)):
    cust = db.query(Customer).filter(
        or_(Customer.customer_id == customer_id, Customer.id == int(customer_id) if customer_id.isdigit() else False)
    ).first()
    if not cust:
        raise HTTPException(status_code=404, detail="Customer savings account not found.")
    return cust


@router.put("/{id}", response_model=CustomerOut, dependencies=[Depends(require_user)])
def update_customer(id: int, payload: CustomerCreate, db: Session = Depends(get_db)):
    lock_customer_write(db)
    cust = db.query(Customer).filter(Customer.id == id).first()
    if not cust:
        raise HTTPException(status_code=404, detail="Customer savings account not found.")
    identity = validate_customer_identity(db, payload, cust)

    name_parts = [payload.salutation, payload.first_name, payload.middle_name, payload.last_name]
    full_name = " ".join([p.strip() for p in name_parts if p and p.strip()])

    cust.salutation = payload.salutation or "Mr."
    cust.first_name = payload.first_name.strip()
    cust.middle_name = payload.middle_name.strip() if payload.middle_name else None
    cust.last_name = payload.last_name.strip()
    cust.full_name = full_name
    cust.address = payload.address.strip() if payload.address else None
    for field, value in identity.items():
        setattr(cust, field, value)
    removed = []
    for field in DOCUMENT_FIELDS.values():
        if field in payload.model_fields_set:
            if not getattr(payload, field):
                removed.append(getattr(cust, field))
            setattr(cust, field, getattr(payload, field) or None)
    if payload.opening_balance is not None:
        cust.opening_balance = payload.opening_balance
    if payload.status:
        cust.status = payload.status

    db.commit()
    for path in set(removed):
        delete_unlinked_document(db, path)
    db.refresh(cust)
    return cust


@router.patch("/{id}/documents/{doc_type}", response_model=CustomerOut, dependencies=[Depends(require_user)])
def update_customer_document(id: int, doc_type: str, payload: CustomerDocumentUpdate, db: Session = Depends(get_db)):
    field = DOCUMENT_FIELDS.get(doc_type)
    if not field:
        raise HTTPException(status_code=404, detail="Document type not found.")
    if payload.path is not None and (
        not UPLOAD_PATH.fullmatch(payload.path)
        or not Path(payload.path).name.startswith(f"{doc_type}_")
        or not (Path(UPLOAD_DIR) / Path(payload.path).name).is_file()
    ):
        raise HTTPException(status_code=422, detail="Upload the document before attaching it to the account.")
    cust = db.get(Customer, id)
    if not cust:
        raise HTTPException(status_code=404, detail="Customer savings account not found.")
    removed = getattr(cust, field) if payload.path is None else None
    setattr(cust, field, payload.path)
    db.commit()
    delete_unlinked_document(db, removed)
    db.refresh(cust)
    return cust

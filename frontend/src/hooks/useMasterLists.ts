import { useCallback, useEffect, useState } from 'react';
import { fetchPesticideProducts, createPesticideProduct, fetchListOptions, createListOption } from '../api/client';
import { PESTICIDE_PRODUCT_LIST } from '../types';
import { getStoredProducts } from '../utils/productStore';
import { getMarathiItem, phoneticTransliterate } from '../utils/translator';

const mergeProducts = (...lists: string[][]): string[] =>
  Array.from(new Map(lists.flat().map(name => [name.toLowerCase(), name])).values());

/**
 * Server-driven product master list (pesticide_product_master).
 * - Loads from the API on mount (merged with local inventory names so nothing is lost)
 * - addProduct() persists to the server, then refreshes so the new item shows everywhere
 */
export const useProductList = () => {
  const [productList, setProductList] = useState<string[]>(() => getStoredProducts());

  const refresh = useCallback(async () => {
    try {
      const server = await fetchPesticideProducts();
      const serverNames = (server || []).map((p: { name_en: string }) => p.name_en).filter(Boolean);
      setProductList(previous => mergeProducts(previous, PESTICIDE_PRODUCT_LIST, getStoredProducts(), serverNames));
    } catch {
      // Offline: keep the local list
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const addProduct = useCallback(async (name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return { ok: false, error: new Error('Enter a product name.') } as const;
    try {
      const translated = getMarathiItem(trimmed);
      const product = await createPesticideProduct(trimmed, translated !== trimmed ? translated : phoneticTransliterate(trimmed));
      setProductList(previous => mergeProducts(previous, [product.name_en]));
      return { ok: true, name: product.name_en } as const;
    } catch (error) {
      return { ok: false, error } as const;
    }
  }, []);

  return { productList, setProductList, addProduct, refresh };
};

/**
 * Generic persisted dropdown options (list_options_master) merged with static defaults.
 */
export const usePersistentOptions = (category: string, staticDefaults: string[]) => {
  const [options, setOptions] = useState<string[]>(staticDefaults);

  useEffect(() => {
    let alive = true;
    fetchListOptions(category)
      .then(server => {
        if (alive && Array.isArray(server)) {
          setOptions(Array.from(new Set([...staticDefaults, ...server])));
        }
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [category]);

  const addOption = useCallback(async (raw: string) => {
    const name = raw.trim();
    if (!name) return;
    setOptions(prev => Array.from(new Set([...prev, name])));   // show immediately
    try {
      const server = await createListOption(category, name);    // persist + authoritative list back
      setOptions(Array.from(new Set([...staticDefaults, ...server])));
    } catch {
      // Offline: the local addition remains visible
    }
  }, [category]);

  return { options, addOption };
};

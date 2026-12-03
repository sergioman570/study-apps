// Remove-ads purchase. The price is set in Play Console / App Store Connect and
// shown from the store at runtime. It is never written in this code.
//
// Build 1 ships a stub so every screen works on web and in Expo Go.
// Build 2 swaps this for the real store SDK (RevenueCat or expo-iap) in a
// development build, once Sam has created the store accounts and the product.
export const REMOVE_ADS_PRODUCT_ID = 'remove_ads';

export type PurchaseResult = { ok: true } | { ok: false; reason: 'unavailable' | 'cancelled' | 'error' };

export async function getRemoveAdsPrice(): Promise<string | null> {
  return null; // null = "not available yet"; the UI hides the price.
}

export async function buyRemoveAds(): Promise<PurchaseResult> {
  return { ok: false, reason: 'unavailable' };
}

export async function restorePurchases(): Promise<boolean> {
  return false;
}

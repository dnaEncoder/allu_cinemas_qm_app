/* "Use at checkout": apply a voucher to the cart and go there.
   With an empty cart (or a cart the voucher doesn't fit yet) the voucher is
   pre-selected and the user lands on the menu; computeCartTotals only
   discounts once checkVoucher passes, so nothing is ever over-applied. */
import { useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useAppStore } from "@/store";
import { getProduct } from "@/data/products";
import { formatINR } from "@/lib/format";

export function useVoucherAtCheckout(): (voucherId: string) => void {
  const navigate = useNavigate();
  return useCallback(
    (voucherId: string) => {
      const st = useAppStore.getState();
      const voucher = st.vouchers.find((v) => v.id === voucherId);
      if (!voucher) return;
      st.closeSheet();
      if (st.cartLines.length > 0) {
        const res = st.applyVoucher(voucherId);
        if (res.ok) {
          st.showToast({ message: res.message, tone: "success" });
        } else {
          useAppStore.setState({ appliedVoucherId: voucherId });
          st.showToast({ message: `${voucher.title} is selected. ${res.message}.` });
        }
        navigate("/cart");
        return;
      }
      // Empty cart: keep it selected for checkout and send them to the menu.
      useAppStore.setState({ appliedVoucherId: voucherId });
      const b = voucher.benefit;
      const hint =
        b.kind === "free-item"
          ? `Add a ${getProduct(b.productId)?.name ?? "the item"} and it's free`
          : b.kind === "flat" && b.minSpend
            ? `Saved for checkout · spend ${formatINR(b.minSpend)} to use it`
            : "Saved for checkout · add something you like";
      st.showToast({ message: hint, tone: "success" });
      navigate(b.kind === "flat" && b.category ? `/menu#${b.category}` : "/menu");
    },
    [navigate],
  );
}

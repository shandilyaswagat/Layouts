export const formatValue = (x: number | null, cash = false) =>
  x == null
    ? "—"
    : x.toLocaleString(
        "en-US",
        cash
          ? { style: "currency", currency: "USD" }
          : { maximumFractionDigits: 4 },
      );

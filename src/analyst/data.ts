export const regions = ["North America", "Europe", "Asia Pacific", "Other"];
export const months = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const names = [
  "Mia Patel",
  "Noah Wilson",
  "Olivia Chen",
  "Ethan Park",
  "Ava Johnson",
  "Sofia Rossi",
  "Lucas Martin",
  "Amelia Brown",
  "James Taylor",
  "Arjun Shah",
  "Isla Davis",
  "Chloe Nguyen",
  "Daniel Kim",
  "Zara Ali",
  "Leo Garcia",
  "Aria White",
  "Emma Watson",
  "Liam Walker",
  "Ella Moore",
  "Jack Liu",
  "Alice Roy",
  "Maya Singh",
  "Leo Foster",
  "Theo Scott",
];
const products = [
  "Canvas tote",
  "Travel backpack",
  "Desk lamp",
  "Ceramic vase",
  "Linen throw",
  "Oak tray",
  "Wool blanket",
  "Cotton cushion",
];
export type Order = {
  id: number;
  date: string;
  customer: string;
  region: string;
  product: string;
  cents: number;
};
const pad = (n: number) => String(n).padStart(2, "0");
export function days(m: number) {
  return new Date(Date.UTC(2025, m + 1, 0)).getUTCDate();
}
function generate() {
  let seed = 719;
  function rand() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  const pick = (items: string[]) => items[Math.floor(rand() * items.length)];
  const rows: Order[] = [];
  const volume = [
    78, 88, 79, 94, 92, 106, 98, 116, 108, 120, 114, 134, 98, 112, 105, 123,
    117, 133, 126, 148, 132, 151, 146, 166,
  ];
  for (let m = 0; m < 24; m++) {
    const count = volume[m];
    for (let i = 0; i < count; i++) {
      const r = rand(),
        region = regions[r < 0.427 ? 0 : r < 0.712 ? 1 : r < 0.905 ? 2 : 3];
      const date = [
        2025 + Math.floor(m / 12),
        pad((m % 12) + 1),
        pad(1 + Math.floor((i * days(m)) / count)),
      ].join("-");
      const cents = Math.round(
        (3000 + rand() * 10900) * (1 + 0.009 * m + 0.055 * Math.sin(m * 2)),
      );
      rows.push({
        id: 10001 + rows.length,
        date,
        region,
        customer: pick(names),
        product: pick(products),
        cents,
      });
    }
  }
  return rows.reverse();
}
export const orders = generate();
export function select(month: number, region: string, year = 2026) {
  const prefix = String(year) + (month < 0 ? "" : "-" + pad(month + 1));
  return orders.filter(
    (o) => o.date.startsWith(prefix) && (!region || o.region === region),
  );
}
export function metrics(rows: Order[]) {
  const sales = rows.reduce((sum, o) => sum + o.cents, 0);
  return [sales, rows.length, rows.length ? sales / rows.length : 0];
}
export function series(rows: Order[], month: number) {
  const grouped = Array.from(
    { length: month < 0 ? 12 : days(month) },
    () => [] as Order[],
  );
  for (const row of rows)
    grouped[
      Number(month < 0 ? row.date.slice(5, 7) : row.date.slice(8)) - 1
    ].push(row);
  return grouped.map(metrics);
}
export const money = (c: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(
    c / 100,
  );
export const displayDate = (d: string) =>
  months[Number(d.slice(5, 7)) - 1] +
  " " +
  Number(d.slice(8)) +
  ", " +
  d.slice(0, 4);

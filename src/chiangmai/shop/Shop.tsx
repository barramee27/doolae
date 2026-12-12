import { ArrowLeft, ArrowRight, ExternalLink, Minus, Plus, ShoppingBasket, Truck } from "lucide-react";
import { useRef, useState } from "react";
import { Sheet } from "../Details";
import { FilterArt, MaskArt } from "./ProductArt";
import "./shop.css";

interface ShopProps {
  thai: boolean;
  close: () => void;
}
const catalog = [
  {
    id: "mask",
    price: 120,
    Art: MaskArt,
    name: ["Particle masks", "หน้ากากกรองฝุ่น"],
    unit: ["Pack of 5", "แพ็ก 5 ชิ้น"],
    note: ["Check the size and fit for each person.", "เลือกขนาดที่พอดีกับใบหน้าของแต่ละคน"],
    search: "หน้ากากกรองฝุ่น PM2.5",
  },
  {
    id: "filter",
    price: 490,
    Art: FilterArt,
    name: ["Purifier filter", "ไส้กรองเครื่องฟอกอากาศ"],
    unit: ["1 filter", "1 ชิ้น"],
    note: ["Match the filter to your purifier model.", "ตรวจสอบรุ่นไส้กรองให้ตรงกับเครื่องที่บ้าน"],
    search: "ไส้กรองเครื่องฟอกอากาศ",
  },
] as const;
type Item = (typeof catalog)[number]["id"];
const empty: Record<Item, number> = { mask: 0, filter: 0 };
const thb = (price: number) => `฿${price.toLocaleString("en-US")}`;

export default function Shop({ thai, close }: ShopProps) {
  const [cart, setCart] = useState(empty);
  const [review, setReview] = useState(false);
  const content = useRef<HTMLFieldSetElement>(null);
  const lang = thai ? 1 : 0;
  const items = catalog.filter((item) => cart[item.id] > 0);
  const subtotal = items.reduce((sum, { id, price }) => sum + price * cart[id], 0);
  const shipping = subtotal > 0 ? 40 : 0;

  function adjust(id: Item, delta: number) {
    setCart((prev) => ({
      ...prev,
      [id]: Math.min(99, Math.max(0, prev[id] + delta)),
    }));
  }
  function switchView(showReview: boolean) {
    setReview(showReview);
    const dialog = content.current?.closest("dialog");
    dialog?.scrollTo({ top: 0 });
    content.current?.focus({ preventScroll: true });
  }
  const title = review
    ? thai
      ? "ตรวจสอบตะกร้า"
      : "Review basket"
    : thai
      ? "ของใช้สำหรับครอบครัว"
      : "Family supplies";
  return (
    <Sheet title={title} thai={thai} close={close}>
      <fieldset className="da-shop" ref={content} tabIndex={-1} aria-label={title}>
        <p className="da-shop-demo">
          {thai
            ? "สาธิตการเลือกซื้อ · ราคาตัวอย่าง ไม่มีการสั่งซื้อหรือจัดส่งจริง"
            : "Shopping demo · Sample prices only. No purchase or delivery."}
        </p>
        {(review ? items : catalog).map(({ id, price, Art, name, unit, note }) => (
          <article key={id} className="da-shop-product">
            <Art />
            <div className="da-shop-info">
              <h3>{name[lang]}</h3>
              <div className="da-shop-price">
                {thb(price)} <span>· {unit[lang]}</span>
              </div>
              {review ? (
                <div className="da-shop-row">
                  <span>× {cart[id]}</span>
                  <strong>{thb(price * cart[id])}</strong>
                </div>
              ) : (
                <>
                  <p>{note[lang]}</p>
                  <div className="da-shop-stepper">
                    <button
                      type="button"
                      aria-label={`${thai ? "ลดจำนวน" : "Remove one"} ${name[lang]}`}
                      disabled={!cart[id]}
                      onClick={() => adjust(id, -1)}
                    >
                      <Minus size={18} />
                    </button>
                    <output aria-label={`${name[lang]} ${thai ? "จำนวน" : "quantity"}`}>
                      {cart[id]}
                    </output>
                    <button
                      type="button"
                      aria-label={`${thai ? "เพิ่มจำนวน" : "Add one"} ${name[lang]}`}
                      disabled={cart[id] >= 99}
                      onClick={() => adjust(id, 1)}
                    >
                      <Plus size={18} />
                    </button>
                  </div>
                </>
              )}
            </div>
          </article>
        ))}
        <div className="da-shop-summary">
          <div className="da-shop-row">
            <span>
              <ShoppingBasket size={18} />
              {thai ? "ค่าสินค้า" : "Subtotal"}
            </span>
            {thb(subtotal)}
          </div>
          <div className="da-shop-row">
            <span>
              <Truck size={18} />
              {thai ? "ค่าส่งตัวอย่าง" : "Sample delivery"}
            </span>
            {thb(shipping)}
          </div>
          <div className="da-shop-row da-shop-total" aria-live="polite" aria-atomic="true">
            <span>{thai ? "ยอดรวมตัวอย่าง" : "Sample total"}</span>
            <strong>{thb(subtotal + shipping)}</strong>
          </div>
        </div>
        {review ? (
          <>
            <button type="button" className="da-primary da-shop-cta" onClick={() => switchView(false)}>
              <ArrowLeft size={18} />
              {thai ? "แก้ไขตะกร้า" : "Edit basket"}
            </button>
            <div className="da-shop-browse">
              <p>
                {thai
                  ? "ถ้าต้องการซื้อจริง เลือกดูสินค้าบน Shopee ในแท็บใหม่ ราคาจริงขึ้นอยู่กับผู้ขาย"
                  : "Browse Shopee in a new tab for current products and seller prices."}
              </p>
              {items.map(({ id, search, name }) => (
                <a
                  key={id}
                  href={`https://shopee.co.th/search?keyword=${encodeURIComponent(search)}`}
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  {name[lang]} <ExternalLink size={16} />
                </a>
              ))}
            </div>
          </>
        ) : (
          <button
            type="button"
            className="da-primary da-shop-cta"
            disabled={!subtotal}
            onClick={() => switchView(true)}
          >
            {thai ? "ตรวจสอบตะกร้า" : "Review basket"} <ArrowRight size={18} />
          </button>
        )}
      </fieldset>
    </Sheet>
  );
}

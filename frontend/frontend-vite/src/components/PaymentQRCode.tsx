import { useRef } from "react";
import { QrCode, Maximize2, X } from "lucide-react";
import paymentQR from "../assets/payment/carwash-payment-qr.webp";
import "./PaymentQRCode.css";

export default function PaymentQRCode({ compact = false }: { compact?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);

  return <>
    {compact ? <button type="button" className="ks-payqr-compact" onClick={() => dialog.current?.showModal()}><QrCode size={18}/> Scan &amp; Pay QR</button> : <section className="ks-payqr-card" aria-label="Car wash payment QR code">
    <div className="ks-payqr-copy">
      <span className="ks-payqr-kicker"><QrCode size={18}/> PAYMENT QR</span>
      <h2>Scan &amp; Pay</h2>
      <p className="ks-payqr-name">Karthikeya Speed Car Wash &amp; Detail</p>
      <p>Open your UPI payment app, scan the centre's QR code and enter the agreed bill amount. Confirm the recipient name before paying.</p>
      <button type="button" className="ks-payqr-button" onClick={() => dialog.current?.showModal()}><Maximize2 size={18}/> Show Full QR</button>
      <small>Payment must be verified by the admin. Scanning does not automatically close a bill.</small>
    </div>
    <button type="button" className="ks-payqr-preview" onClick={() => dialog.current?.showModal()} aria-label="Enlarge payment QR code"><img src={paymentQR} alt="Original PNB E-Swar payment QR code for the car wash centre" width={461} height={664}/></button>
    </section>}
    <dialog ref={dialog} className="ks-payqr-dialog" aria-label="Full payment QR code" onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
      <div className="ks-payqr-dialog-body">
        <div className="ks-payqr-dialog-header"><h2>Scan &amp; Pay</h2><button type="button" aria-label="Close payment QR" onClick={() => dialog.current?.close()} autoFocus><X size={24}/></button></div>
        <img src={paymentQR} alt="Original car wash merchant payment QR code" width={461} height={664}/>
        <p>Verify the recipient and bill amount in your payment app. Admin confirms payment after receipt.</p>
      </div>
    </dialog>
  </>;
}

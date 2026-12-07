import { useRef } from "react";

import {
  QrCode,
  Maximize2,
  X,
  Smartphone,
} from "lucide-react";

import paymentQR from "../assets/payment/carwash-payment-qr.webp";

import "./PaymentQRCode.css";

interface PaymentQRCodeProps {
  compact?: boolean;
  customerPayment?: boolean;
}

export default function PaymentQRCode({
  compact = false,
  customerPayment = false,
}: PaymentQRCodeProps) {
  const dialog = useRef<HTMLDialogElement>(null);

  const isMobile =
    typeof navigator !== "undefined" &&
    /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

  const upiId =
    import.meta.env.VITE_MERCHANT_UPI_ID?.trim() || "";

  const hasValidUPI = /^[^\s@]+@[^\s@]+$/.test(upiId);

  const canOpenUPI =
    customerPayment && isMobile && hasValidUPI;

  // Open QR image
  const openQR = () => {
    dialog.current?.showModal();
  };

  // Open UPI Payment Application
  const openPayment = () => {
    if (canOpenUPI) {
      const merchantName = "Karthikeya Speed Car Wash";

      const upiURL =
        `upi://pay?pa=${encodeURIComponent(upiId)}` +
        `&pn=${encodeURIComponent(merchantName)}` +
        `&cu=INR` +
        `&tn=${encodeURIComponent("Car Wash Payment")}`;

      window.location.href = upiURL;

      return;
    }

    openQR();
  };

  return (
    <>
      {compact ? (
        <>
          <button
            type="button"
            className="ks-payqr-compact"
            onClick={openPayment}
          >
            {canOpenUPI ? (
              <Smartphone size={18} />
            ) : (
              <QrCode size={18} />
            )}

            {canOpenUPI
              ? "Pay via UPI"
              : "Scan & Pay QR"}
          </button>

          {/* QR fallback for mobile customers */}
          {canOpenUPI && (
            <button
              type="button"
              className="ks-payqr-compact"
              onClick={openQR}
            >
              <QrCode size={18} />
              Show QR
            </button>
          )}
        </>
      ) : (
        <section
          className="ks-payqr-card"
          aria-label="Car wash payment QR code"
        >
          <div className="ks-payqr-copy">
            <span className="ks-payqr-kicker">
              <QrCode size={18} />
              PAYMENT QR
            </span>

            <h2>Scan &amp; Pay</h2>

            <p className="ks-payqr-name">
              Karthikeya Speed Car Wash &amp; Detail
            </p>

            <p>
              {canOpenUPI
                ? "Open your UPI payment app and enter the agreed bill amount."
                : "Open your UPI payment app, scan the centre's QR code and enter the agreed bill amount."}
            </p>

            <button
              type="button"
              className="ks-payqr-button"
              onClick={openPayment}
            >
              {canOpenUPI ? (
                <Smartphone size={18} />
              ) : (
                <Maximize2 size={18} />
              )}

              {canOpenUPI
                ? "Pay via UPI"
                : "Show Full QR"}
            </button>

            <small>
              Payment must be verified by the admin.
              Opening the payment app does not automatically
              close a bill.
            </small>
          </div>

          <button
            type="button"
            className="ks-payqr-preview"
            onClick={openQR}
            aria-label="Enlarge payment QR code"
          >
            <img
              src={paymentQR}
              alt="Original PNB E-Swar payment QR code"
              width={461}
              height={664}
            />
          </button>
        </section>
      )}

      {/* QR IMAGE MODAL */}

      <dialog
        ref={dialog}
        className="ks-payqr-dialog"
        aria-label="Full payment QR code"
        onClick={(event) => {
          if (event.target === event.currentTarget) {
            dialog.current?.close();
          }
        }}
      >
        <div className="ks-payqr-dialog-body">
          <div className="ks-payqr-dialog-header">
            <h2>Scan &amp; Pay</h2>

            <button
              type="button"
              aria-label="Close payment QR"
              onClick={() => dialog.current?.close()}
              autoFocus
            >
              <X size={24} />
            </button>
          </div>

          <img
            src={paymentQR}
            alt="Original car wash merchant payment QR code"
            width={461}
            height={664}
          />

          {canOpenUPI && (
            <button
              type="button"
              className="ks-payqr-button"
              onClick={openPayment}
            >
              <Smartphone size={18} />
              Open UPI Payment App
            </button>
          )}

          <p style={{ color: "#475569" }}>
            Verify the recipient and bill amount in your
            payment app. Admin confirms payment after receipt.
          </p>
        </div>
      </dialog>
    </>
  );
}
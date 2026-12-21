type CheckoutResult = {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
};

export type CheckoutOrder = {
  key_id: string;
  order_id: string;
  amount: number;
  currency: string;
};

type CheckoutConstructor = new (options: {
  key: string;
  order_id: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  handler: (result: CheckoutResult) => void;
  modal: { ondismiss: () => void };
}) => { open: () => void };

const checkoutWindow = window as Window & { Razorpay?: CheckoutConstructor };
let scriptLoad: Promise<CheckoutConstructor> | undefined;

export async function loadCheckout() {
  if (checkoutWindow.Razorpay) return checkoutWindow.Razorpay;
  if (!scriptLoad) {
    scriptLoad = new Promise<CheckoutConstructor>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.async = true;

      const fail = () => {
        clearTimeout(timeout);
        script.remove();
        reject(new Error("Unable to load Razorpay Checkout"));
      };

      const timeout = window.setTimeout(fail, 15000);
      script.onload = () => {
        clearTimeout(timeout);
        if (checkoutWindow.Razorpay) resolve(checkoutWindow.Razorpay);
        else fail();
      };
      script.onerror = fail;
      document.head.appendChild(script);
    }).catch(error => {
      scriptLoad = undefined;
      throw error;
    });
  }
  return scriptLoad;
}

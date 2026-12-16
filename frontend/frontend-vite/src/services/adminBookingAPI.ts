import api, { ServiceAPI } from "./api";

export type BookingDetails = {
  customer_name: string;
  mobile: string;
  car_make: string;
  car_number: string;
};

export type BookingService = {
  id: number;
  name: string;
  price: string | null;
};

type CatalogueService = {
  id: number;
  service_name: string;
  price: string | number | null;
  is_active: boolean;
};

export const AdminBookingAPI = {
  async services() {
    const { data } = await ServiceAPI.getAllAdmin();

    const services: BookingService[] = (data.data as CatalogueService[])
      .filter((service) => service.is_active)
      .map((service) => ({
        id: service.id,
        name: service.service_name,
        price: service.price == null ? null : String(service.price),
      }));

    return { data: { data: services } };
  },

  editDetails(requestId: number, details: BookingDetails) {
    return api.put(`/admin/requests/${requestId}/details`, details);
  },

  addRequestService(requestId: number, serviceId: number) {
    return api.post(`/admin/requests/${requestId}/services`, {
      service_id: serviceId,
    });
  },

  addInvoiceService(invoiceId: number, serviceId: number) {
    return api.post(`/admin/invoices/${invoiceId}/services`, {
      service_id: serviceId,
    });
  },
};
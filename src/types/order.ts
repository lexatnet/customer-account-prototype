export type ItemStatus = 'matched' | 'pending';

export type PaymentStatus = 'unpaid' | 'paid';

export interface OrderItem {
  id: number;
  clientName: string;
  supplierName: string | null;
  supplierSku: string | null;
  quantity: number;
  unit: string;
  unitPriceKopecks: number | null;
  lineTotalKopecks: number | null;
  shippingEta: string | null;
  status: ItemStatus;
}

export interface Payer {
  name: string;
  inn: string;
  kpp: string;
  address: string;
  email: string;
  isFictional: boolean;
  note: string;
}

export interface Invoice {
  number: string;
  filename: string;
  url: string;
  isTraining: boolean;
  note: string;
}

export interface Order {
  number: string;
  paymentStatus: PaymentStatus;
  processedCount: number;
  totalCount: number;
  currency: 'RUB';
  totalKopecks: number;
  payer: Payer;
  invoice: Invoice;
  items: OrderItem[];
  processingNote: string;
}

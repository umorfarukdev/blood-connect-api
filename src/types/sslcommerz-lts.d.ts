declare module "sslcommerz-lts" {
  interface SSLCommerzInitResponse {
    GatewayPageURL?: string;
    [key: string]: unknown;
  }

  class SSLCommerzPayment {
    constructor(storeId: string | undefined, storePassword: string | undefined, isLive: boolean);
    init(data: Record<string, unknown>): Promise<SSLCommerzInitResponse>;
  }

  export = SSLCommerzPayment;
}

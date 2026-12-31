import { AsyncLocalStorage } from "node:async_hooks";

export interface RequestContext {
    requestId: string;
    ip?: string;
}

const storage = new AsyncLocalStorage<RequestContext>();

export const runWithRequestContext = <T>(context: RequestContext, fn: () => T) => storage.run(context, fn);
export const getRequestContext = () => storage.getStore();

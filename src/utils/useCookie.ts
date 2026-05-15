import { parse, serialize, type CookieSerializeOptions } from "cookie-es";
import { destr } from "destr";

type CookieValue =
  | string
  | number
  | boolean
  | Record<string, unknown>
  | unknown[]
  | null;

interface CookieOptions<T = CookieValue>
  extends Omit<CookieSerializeOptions, "encode"> {
  default?: () => T;
  decode?: (value: string) => T;
  encode?: (value: string) => string;
}

const defaultOptions = {
  path: "/",
  sameSite: "lax" as const,
  encode: encodeURIComponent,
};

const isBrowser = (): boolean => typeof document !== "undefined";

const buildOptions = <T>(opts?: CookieOptions<T>): CookieOptions<T> => ({
  ...defaultOptions,
  ...(opts || {}),
});

const toSerializeOptions = <T>(
  options: CookieOptions<T>,
  maxAge: number,
): CookieSerializeOptions => ({
  domain: options.domain,
  encode: options.encode,
  expires: options.expires,
  httpOnly: options.httpOnly,
  maxAge: options.maxAge ?? maxAge,
  partitioned: options.partitioned,
  path: options.path,
  priority: options.priority,
  sameSite: options.sameSite,
  secure: options.secure,
  stringify: options.stringify,
});

export const getCookie = <T = string>(
  name: string,
  opts?: CookieOptions<T>,
): T | null => {
  if (!isBrowser()) return opts?.default?.() ?? null;

  const options = buildOptions(opts);
  const cookies = parse(document.cookie || "");
  const value = cookies[name];

  if (value === undefined) {
    return opts?.default?.() ?? null;
  }

  return options.decode ? options.decode(value) : destr<T>(value);
};

export const setCookie = <T = CookieValue>(
  name: string,
  value: T,
  opts?: CookieOptions<T>,
): void => {
  if (!isBrowser()) return;

  const options = buildOptions(opts);

  document.cookie = serialize(
    name,
    value,
    toSerializeOptions(options, 60 * 60 * 24 * 30),
  );
};

export const removeCookie = (name: string, opts?: CookieOptions): void => {
  if (!isBrowser()) return;

  const options = buildOptions(opts);

  document.cookie = serialize(name, "", toSerializeOptions(options, -1));
};

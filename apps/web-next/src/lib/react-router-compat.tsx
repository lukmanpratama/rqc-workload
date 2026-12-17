'use client';

import NextLink from 'next/link';
import { usePathname, useRouter, useSearchParams, useParams as useNextParams } from 'next/navigation';
import { useCallback, useEffect, type ComponentProps, type ReactNode } from 'react';

type LinkBaseProps = Omit<ComponentProps<typeof NextLink>, 'href' | 'className' | 'children'>;
type LinkProps = LinkBaseProps & {
  to: string;
  className?: string;
  children?: ReactNode;
};
type NavigationOptions = { replace?: boolean; state?: unknown };

export function Link({ to, ...props }: LinkProps) {
  return <NextLink href={to} {...props} />;
}

export function NavLink({
  to,
  end = false,
  className,
  children,
  ...props
}: LinkBaseProps & {
  to: string;
  end?: boolean;
  className?: string | ((state: { isActive: boolean }) => string);
  children?: ReactNode | ((state: { isActive: boolean }) => ReactNode);
}) {
  const pathname = usePathname();
  const isActive = end ? pathname === to : pathname === to || pathname.startsWith(`${to}/`);
  const resolvedClassName = typeof className === 'function' ? className({ isActive }) : className;
  const resolvedChildren = typeof children === 'function' ? children({ isActive }) : children;

  return (
    <NextLink href={to} className={resolvedClassName} {...props}>
      {resolvedChildren}
    </NextLink>
  );
}

export function Navigate({ to, replace = false }: { to: string; replace?: boolean }) {
  const router = useRouter();

  useEffect(() => {
    if (replace) router.replace(to);
    else router.push(to);
  }, [replace, router, to]);

  return null;
}

export function useNavigate() {
  const router = useRouter();
  return useCallback(
    (to: string, options: NavigationOptions = {}) => {
      if (options.replace) router.replace(to);
      else router.push(to);
    },
    [router],
  );
}

export function useLocation() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  return {
    pathname,
    search: searchParams.size ? `?${searchParams.toString()}` : '',
    hash: '',
    state: null as unknown,
    key: pathname,
  };
}

export function useParams<T extends Record<string, string | undefined> = Record<string, string>>() {
  const params = useNextParams();
  const values = Object.fromEntries(
    Object.entries(params).map(([key, value]) => [key, Array.isArray(value) ? value[0] : value]),
  );
  return values as T;
}

export function Outlet() {
  return null;
}

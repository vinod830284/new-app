import React, {
  createContext,
  useContext,
  useEffect,
  useId,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { StyleSheet, View } from 'react-native';

/**
 * Renders overlays (drawers, sheets) above the screen AND the tab bar, without React Native's
 * `Modal`: a Modal is a separate native window that would appear above the app-lock overlay.
 * The host sits inside AppLockGate, so the lock always covers portal content.
 */
type Nodes = Record<string, ReactNode>;
interface PortalApi {
  mount: (key: string, node: ReactNode) => void;
  unmount: (key: string) => void;
}

const PortalContext = createContext<PortalApi | null>(null);

export function PortalHost({ children }: { children: ReactNode }) {
  const [nodes, setNodes] = useState<Nodes>({});
  const api = useMemo<PortalApi>(
    () => ({
      mount: (key, node) => setNodes(current => ({ ...current, [key]: node })),
      unmount: key =>
        setNodes(current => {
          const { [key]: _removed, ...rest } = current;
          return rest;
        }),
    }),
    [],
  );
  const entries = Object.entries(nodes);
  return (
    <PortalContext.Provider value={api}>
      {children}
      {entries.length ? (
        <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
          {entries.map(([key, node]) => (
            <React.Fragment key={key}>{node}</React.Fragment>
          ))}
        </View>
      ) : null}
    </PortalContext.Provider>
  );
}

/** Renders `children` in the nearest PortalHost (or in place when there is none, e.g. in tests). */
export function Portal({ children }: { children: ReactNode }) {
  const api = useContext(PortalContext);
  const key = useId();
  useEffect(() => {
    api?.mount(key, children);
  });
  useEffect(() => () => api?.unmount(key), [api, key]);
  return api ? null : <>{children}</>;
}

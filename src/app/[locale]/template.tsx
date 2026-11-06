/**
 * A template mounts again on every navigation, so this wrapper gives each page the same short fade.
 * It is plain CSS (opacity only), runs without JavaScript and is switched off by reduced motion.
 */
export default function PageTemplate({ children }: { children: React.ReactNode }) {
  return <div className="anim-page">{children}</div>;
}

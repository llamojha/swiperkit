import { STATE_ICONS } from "../art";

/** The icon on the loading, empty, error and resume screens. */
export default function StateIcon({ kind }: { kind: "loading" | "empty" | "error" | "resume" }) {
  const Icon = STATE_ICONS[kind];
  return <Icon />;
}

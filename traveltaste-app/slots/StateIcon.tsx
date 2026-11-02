import { StateArt, type StateKind } from "../art/icons";

/** The icon on the loading, empty, error and resume screens. */
export default function StateIcon({ kind }: { kind: StateKind }) {
  return <StateArt kind={kind} />;
}

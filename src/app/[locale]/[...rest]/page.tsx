import { notFound } from "next/navigation";

/** Unknown addresses render the localized 404 page inside the shell. */
export default function CatchAll() {
  notFound();
}

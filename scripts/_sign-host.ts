import { signedUploadUrl } from "../src/lib/storage/r2";

const url = new URL(await signedUploadUrl("private", "songs/probe/original.m4a", "audio/mp4"));
const names = [...url.searchParams.keys()];
console.log(
  JSON.stringify(
    {
      host: url.host,
      pathStyle: url.pathname.split("/").length > 2 && !url.host.startsWith("daddy-"),
      pathname: url.pathname,
      queryNames: names,
      hasChecksum: names.some((name) => name.toLowerCase().includes("checksum")),
    },
    null,
    2,
  ),
);

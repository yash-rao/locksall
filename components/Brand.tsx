import Link from "next/link";
import Image from "next/image";

export default function Brand() {
  return (
    <Link href="/" className="brand" aria-label="LocksAll home">
      <Image src="/locksall.svg" alt="" width={36} height={40} unoptimized />
      LocksAll
    </Link>
  );
}

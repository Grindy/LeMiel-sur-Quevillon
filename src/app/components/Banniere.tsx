import Image from "next/image";

type BanniereProps = { src: string; alt: string };

// Image pleine largeur en haut de chaque page
export default function Banniere({ src, alt }: BanniereProps) {
  return (
    <section className="accueil-banniere">
      <Image
        src={src}
        alt={alt}
        fill
        priority
        sizes="(min-width: 780px) 780px, 100vw"
        className="accueil-banniere-img"
      />
    </section>
  );
}

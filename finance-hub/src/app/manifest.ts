import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Finance Hub",
    short_name: "Finance Hub",
    description: "Gestão financeira pessoal e do casal",
    start_url: "/inicio",
    display: "standalone",
    background_color: "#f8fafc",
    theme_color: "#0f766e",
    lang: "pt-BR",
    orientation: "portrait",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icons/icon.svg", sizes: "any", type: "image/svg+xml" },
    ],
    categories: ["finance", "productivity"],
    shortcuts: [
      { name: "Nova transação", url: "/transacoes?nova=1" },
      { name: "Calendário", url: "/calendario" },
      { name: "Previsão", url: "/previsao" },
      { name: "Importar extrato", url: "/importar" },
    ],
  };
}

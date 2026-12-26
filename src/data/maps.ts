export type MapId = "swamp" | "meadow";

/** Text the HUD needs for each map. Kept free of three.js so it ships with the page. */
export const mapInfo = {
  swamp: {
    name: "Hutan Rawa",
    title: "Jelajahi hutan rawa Wildan.",
    objective: "Ikuti cahaya lentera. Altar menyimpan cerita, dan Penjaga Rawa menunggu di ujung jalan.",
    hint: "Ikuti jalan setapak dan lentera untuk menemukan gerbang.",
    statueHint: "Patung Wildan. Tekan E atau Interaksi untuk membaca tentang saya.",
    statue: { name: "Altar Wildan", label: "ALTAR" },
    guide: { name: "Penjaga Rawa", label: "PENJAGA", description: "Punya ide proyek? Ia tahu jalannya." },
  },
  meadow: {
    name: "Padang Ksatria",
    title: "Jelajahi padang ksatria Wildan.",
    objective: "Ikuti panji merah. Ksatria yang beristirahat menyimpan cerita, dan Kapten Padang menunggu di perkemahan.",
    hint: "Ikuti jalan setapak dan panji merah untuk menemukan gerbang.",
    statueHint: "Ksatria yang beristirahat. Tekan E atau Interaksi untuk membaca tentang saya.",
    statue: { name: "Ksatria Wildan", label: "KSATRIA" },
    guide: { name: "Kapten Padang", label: "KAPTEN", description: "Punya ide proyek? Ia siap berangkat." },
  },
} as const;

export const mapOrder: MapId[] = ["swamp", "meadow"];

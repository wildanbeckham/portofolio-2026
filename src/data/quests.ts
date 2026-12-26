import { profile, projects, skills } from "@/data/content";
import type { MapId } from "@/data/maps";

/** Everyone the visitor can chat with. The two guides are not here: they open the contact page. */
export type Person = {
  name: string;
  role: string;
  /** Bubble shown the first time the visitor walks up. */
  greeting: string;
  /** Overheard in passing, never aimed at the visitor. */
  chatter: string[];
  /** Small talk when there is no quest to discuss. One conversation per entry, in turn. */
  talk: string[][];
};

export const people = {
  wraith: {
    name: "Sela", role: "Penunggu kabut",
    greeting: "Kamu bisa melihatku?",
    chatter: ["Dingin, ya.", "Kabutnya menebal.", "Siapa yang memanggil?"],
    talk: [
      ["Jangan takut. Aku cuma lewat, sama seperti kabut."],
      ["Dulu aku tersesat di sini.", "Sekarang justru aku yang hafal semua jalannya."],
    ],
  },
  witch: {
    name: "Nyai Lumut", role: "Peramu jamur",
    greeting: "Eh, tamu. Awas jamurnya.",
    chatter: ["Kurang garam.", "Jamurku jangan diinjak!", "Sebentar lagi hujan, kata lututku."],
    talk: [
      ["Jamur yang menyala jangan dimakan.", "Yang tidak menyala juga jangan. Pokoknya jangan."],
      ["Orang mengira rawa ini mati.", "Padahal cuma tidur siang."],
    ],
  },
  shaman: {
    name: "Ki Rimba", role: "Pembaca tanda hutan",
    greeting: "Hutan sudah bilang kamu akan datang.",
    chatter: ["Gagaknya gelisah.", "Akar juga bicara, lho.", "Bulan malam ini pemalu."],
    talk: [
      ["Patung di altar itu menyimpan cerita Wildan.", "Dekati, lalu tekan E. Jangan cuma dipandangi."],
      ["Tanduk ini bukan mahkota.", "Ini pengingat supaya aku menunduk setiap masuk gua."],
    ],
  },
  golem: {
    name: "Si Gempal", role: "Batu yang belajar jalan",
    greeting: "Halo... teman kecil.",
    chatter: ["Krak.", "Satu langkah... lagi.", "Lumutnya... geli."],
    talk: [
      ["Gempal jalan... pelan.", "Tapi Gempal selalu sampai."],
      ["Gempal pernah jatuh tiga kali.", "Bangunnya empat kali. Gempal... salah hitung."],
    ],
  },
  "plague-doctor": {
    name: "Tabib Gagak", role: "Dokter keliling",
    greeting: "Sehat? Coba julurkan lidah.",
    chatter: ["Berikutnya!", "Banyak minum air putih.", "Ini bukan kostum."],
    talk: [
      ["Paruh ini isinya daun mint.", "Kamu sudah mencium bau rawa ini, jadi pasti paham."],
      ["Keluhanmu apa? Kurang tidur karena tenggat?", "Itu bukan penyakit. Itu hari Kamis."],
    ],
  },
  fisherman: {
    name: "Pak Tulang", role: "Pemancing paling sabar",
    greeting: "Ssst. Pelan-pelan.",
    chatter: ["Hampir...", "Tadi ada yang besar sekali.", "Sabar itu separuh umpan."],
    talk: [
      ["Sudah tiga ratus tahun aku duduk di sini.", "Pegal? Ototnya saja sudah tidak ada."],
    ],
  },
  "bakso-seller": {
    name: "Kang Ujang", role: "Tukang bakso salah belok",
    greeting: "Bakso, Mas! Masih panas!",
    chatter: ["Bakso! Baksooo!", "Kok sepi, ya? Padahal malam Minggu.", "Kabutnya bikin kuah cepat dingin."],
    talk: [
      ["Tadinya mau ke pasar. GPS bilang belok kiri.", "Sudah tiga malam. Tapi pelanggannya ramah-ramah, cuma pucat."],
      ["Yang tinggal tulang itu pelanggan tetap.", "Kuahnya selalu tembus ke tanah, tapi bayarnya lancar."],
      ["Ambil dulu semangkuk, bayar belakangan.", "Kalau bisa jangan pakai daun. Kemarin ada yang bayar pakai daun."],
    ],
  },
  knight: {
    name: "Raka", role: "Ksatria merah",
    greeting: "Hai! Kamu orang baru, ya?",
    chatter: ["Hup! Hah!", "Zirah ini makin sempit.", "Kapten tidak lihat, kan?"],
    talk: [
      ["Zirah ini berat?", "Coba bawa semua belanjaan sekali jalan. Kurang lebih begitu."],
      ["Aku berlatih setiap pagi.", "Kalau tidak kesiangan."],
    ],
  },
  paladin: {
    name: "Ayunda", role: "Penjaga sumpah",
    greeting: "Selamat datang di padang ini.",
    chatter: ["Anginnya enak hari ini.", "Yang merah mekar lagi."],
    talk: [
      ["Ksatria di tengah padang itu menyimpan cerita Wildan.", "Duduklah sebentar di dekatnya. Tekan E, ia akan bercerita."],
      ["Kami bergantian menemaninya.", "Tidak ada yang menyuruh. Rasanya memang harus begitu."],
    ],
  },
  ranger: {
    name: "Laras", role: "Penjelajah",
    greeting: "Langkahmu berisik, tapi ramah.",
    chatter: ["Ada jejak kelinci.", "Angin dari barat.", "Ssst, burungnya hinggap."],
    talk: [
      ["Kalau tersesat, ikuti panji merah.", "Pasti sampai ke suatu tempat."],
      ["Kelinci di sini jangan dikejar.", "Diam saja, nanti mereka yang penasaran."],
    ],
  },
  bard: {
    name: "Damar", role: "Penyanyi keliling",
    greeting: "Penonton! Akhirnya ada penonton!",
    chatter: ["La la... bukan, bukan itu.", "Rima untuk padang... kunang?", "Senar ketiga fals lagi."],
    talk: [
      ["Aku sedang menulis lagu tentang kamu.", "Baru dapat satu kata. \"Oh.\""],
      ["Topi ini warisan kakekku.", "Bulunya warisan ayam yang sangat marah."],
    ],
  },
  squire: {
    name: "Bima", role: "Calon ksatria",
    greeting: "Wah, kamu ksatria sungguhan?",
    chatter: ["Satu, dua, tusuk!", "Tombaknya lebih tinggi dari aku.", "Nanti aku juga punya jubah."],
    talk: [
      ["Kata Raka, ksatria tidak boleh takut gelap.", "Kata Kapten, Raka tidur pakai lentera."],
      ["Kalau sudah besar aku mau jaga kastel itu.", "Atau jadi tukang roti. Belum kuputuskan."],
    ],
  },
  angler: {
    name: "Pak Banyu", role: "Pemancing berhelm",
    greeting: "Hati-hati, pinggir kolamnya licin.",
    chatter: ["Nah... nah... yah, lepas.", "Ikannya pintar-pintar."],
    talk: [
      ["Helm ini untuk jaga-jaga.", "Ikan di sini kadang melawan."],
      ["Aku pensiun dari perang supaya bisa duduk begini.", "Keputusan terbaik seumur hidup."],
    ],
  },
  cook: {
    name: "Bu Sari", role: "Juru masak perkemahan",
    greeting: "Eh, sudah makan belum?",
    chatter: ["Siapa yang ambil daun salamku?", "Sedikit lagi matang.", "Raka, cuci tangan dulu!"],
    talk: [
      ["Zirah boleh berat, perut jangan kosong.", "Di sini aturannya cuma itu."],
      ["Kapten galak? Ah, tidak.", "Taruh saja semur jengkol di depannya, langsung jadi penyair."],
      ["Resepnya dari ibuku. Takarannya pakai perasaan.", "Makanya Bima selalu gagal menirunya."],
    ],
  },
} as const satisfies Record<string, Person>;
export type PersonId = keyof typeof people;

/** Overheard when two of them meet. They take turns, and the first one named begins. */
export const banter: readonly { who: readonly [PersonId, PersonId]; lines: readonly string[] }[] = [
  { who: ["shaman", "bakso-seller"], lines: ["Satu mangkuk. Mienya dipisah.", "Siap, Ki. Tanduknya awas kena lampu."] },
  { who: ["shaman", "bakso-seller"], lines: ["Hutan bilang kuahmu kurang garam.", "Hutan bayarnya pakai apa, Ki?", "Pakai daun."] },
  { who: ["golem", "bakso-seller"], lines: ["Gempal mau... yang bulat.", "Bakso semuanya bulat, Pal.", "Gempal mau... semuanya."] },
  { who: ["plague-doctor", "bakso-seller"], lines: ["Ini higienis?", "Lebih bersih dari paruh Bapak.", "Tambah sambalnya. Demi kesehatan."] },
  { who: ["bakso-seller", "plague-doctor"], lines: ["Makannya bagaimana kalau topengnya dipakai terus?", "Pelan-pelan. Dan tidak rapi."] },
  { who: ["wraith", "fisherman"], lines: ["Dapat ikan, Pak?", "Dapat sabar, Nak.", "Dari tiga ratus tahun lalu?", "Sabar itu tangkapan besar."] },
  { who: ["wraith", "fisherman"], lines: ["Pak Tulang tidak kedinginan?", "Anginnya lewat begitu saja. Tidak ada yang nyangkut."] },
  { who: ["golem", "shaman"], lines: ["Ki... pohon itu bicara?", "Semua pohon bicara, Gempal.", "Dia bilang... Gempal berisik."] },
  { who: ["knight", "squire"], lines: ["Kuda-kudamu terlalu rapat, Bima.", "Kata Kapten, punya Kakak terlalu miring.", "Kita latihan sendiri-sendiri saja."] },
  { who: ["squire", "knight"], lines: ["Kak Raka, kapan aku dapat pedang?", "Kalau tombakmu sudah tidak lebih tinggi dari kamu.", "Tombaknya boleh dipotong?"] },
  { who: ["squire", "cook"], lines: ["Bu, masih lama?", "Sabar, Bima. Wangi dulu, baru matang.", "Perutku yang sudah matang, Bu."] },
  { who: ["ranger", "cook"], lines: ["Ini daun salamnya, Bu.", "Nah, ini baru benar. Tadi Raka bawanya rumput.", "Pantas kudanya ngambek."] },
  { who: ["cook", "ranger"], lines: ["Laras, coba cicip.", "Enak. Kurang asin sedikit.", "Tunggu Damar menyanyi, nanti juga ada air mata."] },
  { who: ["bard", "ranger"], lines: ["Apa yang berima dengan kelinci?", "Kunci.", "Kunci! Kamu jenius, Laras."] },
  { who: ["bard", "cook"], lines: ["Bu, lagu ini tentang sup Ibu.", "Judulnya apa?", "\"Keasinan\".", "Damar, cuci piring."] },
  { who: ["squire", "ranger"], lines: ["Naga itu tidak pernah capek, ya?", "Capek. Makanya dia lebih sering melayang.", "Aku juga mau melayang."] },
  { who: ["knight", "cook"], lines: ["Naganya terbang rendah lagi, Bu.", "Dia cuma mencium wangi semur.", "Jangan-jangan ayam kita..."] },
  { who: ["squire", "bard"], lines: ["Kak, mainkan yang ada naganya.", "Naga mahal. Yang ada ayamnya mau?", "Ayam juga boleh."] },
];

export type Keepsake = {
  title: string;
  /** Every fact here comes from content.ts. */
  text: string;
  /** Index into navLinks: where the visitor can read more. */
  station: 0 | 1 | 2 | 3;
};

export type Quest = {
  map: MapId;
  giver: PersonId;
  title: string;
  /** Journal text before the quest is accepted. */
  teaser: string;
  goal: number;
  /** What the count counts, as in "2 dari 4 suluh". */
  unit: string;
  /** Tracker line while things are still to be found. */
  task: string;
  /** Extra step once everything is found, before going back. */
  deliver?: string;
  turnIn: string;
  offer: string[];
  yes: string;
  no: string;
  accepted: string;
  declined: string;
  reminder: string;
  thanks: string[];
  after: string;
  /** Lines used on the spot, keyed by what is happening. */
  prompts: Record<string, string>;
  keepsake: Keepsake;
};

const later = "Nanti dulu, ya";
/** The name of one of Wildan's projects, as it is written in content.ts. */
const work = (slug: string) => projects.find((project) => project.slug === slug)!.title;

export const quests = {
  lanterns: {
    map: "swamp", giver: "witch", goal: 4, unit: "suluh",
    title: "Suluh yang Padam",
    teaser: "Nyai Lumut kehilangan cahaya di sepanjang jalan setapak.",
    task: "Nyalakan suluh batu di tepi jalan",
    turnIn: "Kembali ke Nyai Lumut",
    offer: [
      "Kamu bawa lentera? Kebetulan sekali.",
      "Angin semalam memadamkan empat suluh batu di tepi jalan. Tanpa cahayanya, kabut jadi berani mendekat.",
      "Tanganku penuh jamur. Mau tolong nyalakan lagi?",
    ],
    yes: "Mau, di mana suluhnya?", no: later,
    accepted: "Cari tiang batu yang dingin di pinggir jalan setapak. Dekati, lalu tekan E.",
    declined: "Tidak apa-apa. Gelapnya juga tidak ke mana-mana.",
    reminder: "Masih ada suluh yang padam. Susuri jalan setapaknya pelan-pelan.",
    thanks: ["Nah, sekarang kabutnya tahu diri.", "Rawa ini berutang terang padamu. Ini, simpan ceritanya."],
    after: "Suluhnya masih menyala semua. Kerjamu rapi.",
    prompts: { near: "Suluh ini padam. Tekan E untuk menyalakannya." },
    keepsake: { title: "Cerita dari altar", text: `Wildan sudah lebih dari ${profile.experienceYears} tahun membangun antarmuka web. Kisah lengkapnya tersimpan di altar.`, station: 0 },
  },
  wisps: {
    map: "swamp", giver: "wraith", goal: 3, unit: "arwah",
    title: "Arwah Kecil yang Tersesat",
    teaser: "Ada yang menangis di dalam kabut, dan Sela tidak bisa menjemput mereka sendirian.",
    task: "Antar arwah kecil pulang ke altar",
    turnIn: "Kembali ke Sela",
    offer: [
      "Ssst. Kamu dengar itu?",
      "Tiga arwah kecil tersesat di dalam kabut. Mereka takut padaku, tapi suka cahaya hangat seperti lenteramu.",
      "Maukah kamu mengantar mereka pulang ke altar?",
    ],
    yes: "Biar kujemput mereka", no: later,
    accepted: "Cari cahaya biru yang gemetar, agak jauh dari jalan. Dekati saja, mereka akan ikut.",
    declined: "Aku mengerti. Mereka masih bisa menunggu sebentar.",
    reminder: "Belum semuanya pulang ke altar. Kalau masih ada cahaya biru yang gemetar di dalam kabut, jemput dulu.",
    thanks: ["Dengar? Sunyi.", "Sunyi yang enak, maksudku. Terima kasih sudah mengantar mereka."],
    after: "Mereka sekarang bermain di atas altar. Kadang terlalu berisik.",
    prompts: { follow: "Arwah kecil ini mengikutimu. Antar ke altar.", home: "Satu arwah kecil sudah pulang." },
    keepsake: { title: "Bekal pengembara", text: `Ada ${skills.length} keahlian di dalam bekal Wildan, dari HTML5 sampai Svelte. Semuanya terbuka di Gerbang Keahlian.`, station: 1 },
  },
  fishing: {
    map: "swamp", giver: "fisherman", goal: 3, unit: "tangkapan",
    title: "Tiga Tarikan Pak Tulang",
    teaser: "Pak Tulang selalu telat menarik joran. Maklum, ototnya sudah tidak ada.",
    task: "Tarik joran saat pelampung tenggelam",
    turnIn: "Bicara dengan Pak Tulang",
    offer: [
      "Pelan-pelan, nanti ikannya bangun.",
      "Tanganku tinggal tulang, jadi tarikanku selalu telat. Sudah tiga ratus tahun begini.",
      "Pinjam tanganmu untuk tiga tarikan saja. Mau?",
    ],
    yes: "Boleh, sini jorannya", no: later,
    accepted: "Perhatikan pelampungnya. Begitu tenggelam, langsung tekan E.",
    declined: "Santai. Aku masih di sini sampai tiga ratus tahun lagi.",
    reminder: "Jorannya menunggu. Berdiri di sebelahku, lalu lempar kailnya.",
    thanks: ["Botol berisi surat! Tolong bacakan, kacamataku hilang.", "Mataku juga, sebetulnya."],
    after: "Duduk saja kalau mau. Ikannya tidak ke mana-mana, aku juga tidak.",
    prompts: {
      cast: "Tekan E untuk melempar kail.",
      wait: "Tunggu sampai pelampungnya tenggelam...",
      bite: "Sekarang! Tekan E!",
      early: "Terlalu cepat. Tunggu pelampungnya tenggelam dulu.",
      late: "Yah, lepas. Umpannya masih ada, coba lagi.",
      catch1: "Sepatu bot tua. Bukan ukuranku.",
      catch2: "Ikan tulang! Sepupu jauh, tolong lepaskan.",
      catch3: "Berat sekali... oh, sebuah botol!",
    },
    keepsake: { title: "Surat dalam botol", text: `"Dari toko online sampai portal layanan publik, ada ${projects.length} karya di balik Gerbang Proyek. Mampirlah." Tintanya luntur, tapi masih terbaca.`, station: 2 },
  },
  delivery: {
    map: "swamp", giver: "bakso-seller", goal: 3, unit: "pesanan",
    title: "Bakso Pesan Antar",
    teaser: "Tiga pelanggan sudah lapar, tapi gerobak Kang Ujang tidak bisa ditinggal.",
    task: "Antar bakso selagi panas",
    turnIn: "Kembali ke Kang Ujang",
    offer: [
      "Mampir! Bakso paling enak di rawa ini. Satu-satunya juga, sih.",
      "Ada tiga pesanan yang harus diantar. Tapi kalau gerobaknya kutinggal, gagak-gagak itu makan duluan.",
      "Langkahmu cepat. Bisa bantu antar, mumpung kuahnya panas?",
    ],
    yes: "Bisa, mana mangkuknya?", no: later,
    accepted: "Mangkuknya di gerobak, satu-satu saja. Kabut di sini cepat bikin dingin, jadi jangan sambil melamun.",
    declined: "Santai. Pelanggan di sini sabar-sabar, ada yang sudah menunggu tiga ratus tahun.",
    reminder: "Masih ada pesanan. Antar satu-satu selagi panas, mangkuk berikutnya kusiapkan di gerobak.",
    thanks: ["Habis semua? Hebat! Tapi... kok mangkuknya kurang satu?", "Gempal lagi. Ya sudah, yang penting perut mereka hangat."],
    after: "Kurir terbaikku! Buat kamu, sambalnya gratis.",
    prompts: {
      take: "Tekan E untuk mengambil pesanan",
      swap: "Tekan E untuk menukar dengan yang panas.",
      give: "Tekan E untuk memberikan bakso ke",
      carry: "Selagi panas, antar ke",
      hurry: "Kuahnya mulai dingin. Buruan!",
      late: "Yah, keburu dingin. Tukar dulu di gerobak Kang Ujang.",
      hot: "Masih panas", tepid: "Mulai dingin", cold: "Sudah dingin",
      thanks1: "Hangat. Aku hampir lupa rasanya.",
      thanks2: "Resep manjur. Diminum tiga kali sehari.",
      thanks3: "Enak... Mangkuknya juga enak.",
    },
    keepsake: { title: "Kartu kurir", text: `Mengawasi kiriman di jalan itu urusan serius. Wildan juga membangun ${work("rajalacak")} untuk memantau armada, lengkap dengan laporan perjalanannya.`, station: 2 },
  },
  wreath: {
    map: "meadow", giver: "paladin", goal: 5, unit: "bunga",
    title: "Bunga untuk Sang Ksatria",
    teaser: "Ayunda ingin mengenang ksatria di tengah padang, tapi tangannya masih kosong.",
    task: "Petik bunga yang berkilau",
    deliver: "Letakkan bunga di dekat sang ksatria",
    turnIn: "Kembali ke Ayunda",
    offer: [
      "Kamu sudah bertemu ksatria yang duduk di tengah padang?",
      "Ia menjaga tempat ini begitu lama sampai bunga tumbuh di sekelilingnya. Besok hari peringatannya, dan tanganku masih kosong.",
      "Bantu aku memetik lima bunga yang paling berkilau, ya?",
    ],
    yes: "Tentu, kupetikkan", no: later,
    accepted: "Cari yang berkilau di antara rumput. Kalau sudah lima, letakkan di dekatnya.",
    declined: "Tidak apa-apa. Bunganya masih mekar sampai sore.",
    reminder: "Lima bunga, lima warna. Setelah itu letakkan di dekat sang ksatria.",
    thanks: ["Lihat, kupu-kupunya ikut datang.", "Aku yakin ia tersenyum di balik helm itu."],
    after: "Karangan bunganya masih segar. Terima kasih, ya.",
    prompts: { near: "Bunga ini berkilau. Tekan E untuk memetiknya.", place: "Tekan E untuk meletakkan bunga di dekat sang ksatria." },
    keepsake: { title: "Perhatian pada detail", text: "Wildan terbiasa bekerja sendiri maupun dalam tim, dan teliti sampai ke detail. Sang ksatria bisa bercerita lebih banyak.", station: 0 },
  },
  horse: {
    map: "meadow", giver: "knight", goal: 1, unit: "kuda",
    title: "Kuda yang Lepas",
    teaser: "Raka ketiduran, talinya lepas, dan kudanya jalan-jalan sendiri.",
    task: "Cari kuda putih di dekat kincir",
    deliver: "Tuntun Angin ke perkemahan",
    turnIn: "Kembali ke Raka",
    offer: [
      "Ssst. Kapten tidak di belakangmu, kan?",
      "Kudaku lepas waktu aku tidur siang. Putih, berpelana, namanya Angin. Memang cocok, datang dan pergi semaunya.",
      "Bisa tolong tuntun dia pulang ke perkemahan?",
    ],
    yes: "Serahkan padaku", no: later,
    accepted: "Biasanya dia merumput di dekat kincir. Dekati, tekan E, lalu jalan ke perkemahan. Dia pasti ikut.",
    declined: "Baik. Kalau Kapten bertanya, kamu tidak melihat apa-apa.",
    reminder: "Angin belum sampai di perkemahan. Kalau belum ketemu, cari di dekat kincir, lalu tuntun dia pulang.",
    thanks: ["Angin! Dasar tukang keluyuran.", "Kamu baru saja menyelamatkan muka seorang ksatria. Itu bukan perkara kecil."],
    after: "Sekarang talinya kuikat dua kali. Tidur siangnya tetap.",
    prompts: { near: "Ini Angin. Tekan E untuk menuntunnya.", lead: "Angin mengikutimu. Jalan ke perkemahan.", home: "Angin sudah sampai di perkemahan." },
    keepsake: { title: "Pulang dengan selamat", text: `Ada ${projects.length} proyek yang sudah Wildan antar sampai tujuan. Lihat satu per satu di Gerbang Proyek.`, station: 2 },
  },
  song: {
    map: "meadow", giver: "bard", goal: 3, unit: "bait",
    title: "Lagu yang Hilang",
    teaser: "Topi Damar terbang, dan tiga bait lagunya ikut hilang.",
    task: "Ulangi nada yang dimainkan Damar",
    turnIn: "Bicara dengan Damar",
    offer: [
      "Jangan bergerak! Langkah kakimu barusan ada iramanya.",
      "Tadi topiku terbang, dan tiga bait laguku ikut hilang. Nadanya masih di kepala, tapi jariku lupa urutannya.",
      "Aku mainkan, kamu ulangi. Bagaimana?",
    ],
    yes: "Ayo, aku siap", no: later,
    accepted: "Perhatikan nada yang menyala, lalu ulangi dengan tombol panah. Mengetuk nadanya juga boleh.",
    declined: "Baik, aku lanjut bersenandung sendiri. Dengan sedih.",
    reminder: "Masih ada bait yang hilang. Siap mendengarkan lagi?",
    thanks: ["Utuh! Laguku utuh lagi!", "Mulai sekarang padang ini punya lagunya sendiri."],
    after: "Laguku masih utuh. Kumainkan terus supaya tidak hilang lagi.",
    prompts: {
      start: "Tekan E untuk mendengarkan nada.",
      listen: "Dengarkan dulu...",
      repeat: "Giliranmu. Ulangi nadanya.",
      right1: "Itu dia! Satu bait kembali.",
      right2: "Dua bait! Telingamu tajam.",
      right3: "Lengkap! Semua bait kembali.",
      wrong: "Hampir. Dengarkan sekali lagi, ya.",
    },
    keepsake: { title: "Nada pembuka", text: "Punya ide yang belum menemukan nadanya? Ceritakan ke Kapten Padang, nanti sampai ke Wildan.", station: 3 },
  },
  hens: {
    map: "meadow", giver: "cook", goal: 3, unit: "ayam",
    title: "Ayam Bu Sari Kabur",
    teaser: "Pintu kandangnya lupa ditutup, dan tiga ayam jalan-jalan di padang.",
    task: "Tangkap ayam, bawa pulang ke kandang",
    turnIn: "Kembali ke Bu Sari",
    offer: [
      "Pas sekali kamu datang. Kuat lari, tidak?",
      "Bima lupa menutup pintu kandang. Sekarang ayamku tiga-tiganya jalan-jalan di padang.",
      "Tolong jemput, ya? Yang hitam larinya paling kencang.",
    ],
    yes: "Kuat, Bu. Aku jemput", no: later,
    accepted: "Kejar sampai dia capek, lalu tekan E. Kandangnya di depan tenda.",
    declined: "Ya sudah. Nanti juga pulang kalau lapar. Atau tidak.",
    reminder: "Kandangnya belum penuh. Kejar sampai capek, tangkap, lalu bawa pulang.",
    thanks: ["Nah, lengkap! Yang hitam mau juga diajak pulang?", "Besok sarapan telur. Jatahmu dua."],
    after: "Kunci kandangnya sekarang kupegang sendiri. Bima pegang sendok saja.",
    prompts: {
      near: "Tekan E untuk menangkap ayam ini.",
      catch1: "Ayamnya nangkring di kepalamu. Bawa ke kandang.",
      catch2: "Dua ayam di kepala. Jangan menunduk.",
      catch3: "Tiga ayam bertumpuk. Kandangnya di depan tenda.",
    },
    keepsake: { title: "Telur pertama", text: `Urusan ayam, Wildan juga pernah. ${work("beliayam")}, tempat memesan ayam secara online, ada di Gerbang Proyek.`, station: 2 },
  },
} as const satisfies Record<string, Quest>;
export type QuestId = keyof typeof quests;
export const questOrder = Object.keys(quests) as QuestId[];

/** Shown once every quest on a map is done. */
export const endings: Record<MapId, { title: string; text: string }> = {
  swamp: { title: "Penerang Rawa", text: "Suluh menyala, arwah pulang, perut kenyang, dan Pak Tulang akhirnya dapat surat. Warga rawa akan mengingat lenteramu." },
  meadow: { title: "Sahabat Padang", text: "Sang ksatria dikelilingi bunga, kuda dan ayam sudah pulang, dan padang ini punya lagu. Semua karena kamu mampir." },
};
export const grandEnding = {
  title: "Pengembara Dua Dunia",
  text: "Semua cerita di sini sudah kamu tuntaskan. Kalau kamu punya cerita sendiri yang ingin dibangun, Wildan siap mendengarnya.",
  station: 3 as const,
  action: "Hubungi Wildan",
};

/** Fixed interface wording, so the same thing keeps the same name everywhere. */
export const questCopy = {
  journal: "Jurnal",
  journalTitle: "Jurnal petualangan",
  journalIntro: "Delapan cerita sampingan, empat di tiap dunia. Kerjakan yang kamu suka, urutannya bebas.",
  keepsakes: "Kenang-kenangan",
  noKeepsakes: "Setiap cerita yang selesai meninggalkan satu kenang-kenangan di sini.",
  status: { new: "Belum dimulai", active: "Sedang berjalan", done: "Selesai" },
  from: "Temui",
  /** Said on the first screen of a world for as long as somebody there still has a mark over the head. */
  asking: "Warga dengan tanda seru butuh bantuanmu.",
  guide: "Tunjukkan arah",
  stopGuide: "Berhenti menunjukkan arah",
  steps: "langkah",
  /** The hint line while the golden arrow is out and nothing is in reach. */
  follow: "Ikuti panah emas di kakimu.",
  started: "Cerita baru",
  finished: "Cerita selesai",
  storiesIn: "Cerita di",
  goThere: "Pindah ke sana",
  next: "Lanjut",
  leave: "Sampai nanti",
  talkTo: "Tekan E untuk mengobrol.",
  reset: "Ulangi semua cerita",
  resetConfirm: "Semua kemajuan akan dihapus. Lanjutkan?",
  resetYes: "Ya, ulangi",
  resetNo: "Batal",
  soundOn: "Nyalakan suara",
  soundOff: "Matikan suara",
} as const;

// Languages. The English text is the key; {0}, {1} are filled in.
// The pharmacy chooses the language in Settings; Indonesian is the default.
export const LANGS = { id: "Bahasa Indonesia", en: "English" };
export const DEFAULT_LANG = "id";

const id = {
  // shared
  "No internet connection. Please try again.": "Tidak ada koneksi internet. Silakan coba lagi.",
  "Something went wrong. Please try again.": "Terjadi kesalahan. Silakan coba lagi.",
  "Try again": "Coba lagi", "Loading…": "Memuat…", "Opening…": "Membuka…",
  "medicine": "obat", "supplier": "supplier", "order": "pesanan", "new name": "nama baru",
  "Box": "Box", "Strip": "Strip", "Bottle": "Botol",
  // supplier page
  "Pharmacy": "Apotek",
  "Send your offers to {0}": "Kirim penawaran Anda ke {0}",
  "This order is closed. Thank you for your help!": "Pesanan ini sudah ditutup. Terima kasih atas bantuannya!",
  "Hello! Please tap your name.": "Halo! Silakan pilih nama Anda.",
  "Not in the list? Please ask the pharmacy to add you.": "Nama Anda tidak ada? Silakan minta apotek untuk menambahkan.",
  "The pharmacy has not added any suppliers yet.": "Apotek belum menambahkan supplier.",
  "Type medicine name": "Ketik nama obat", "Add": "Tambah",
  "Please type the medicine name.": "Silakan ketik nama obat.",
  "Please add a medicine first.": "Silakan tambahkan obat dulu.",
  "Change": "Ubah", "Change {0}": "Ubah {0}", "Remove": "Hapus", "Remove {0}": "Hapus {0}",
  "Thank you! We got your list.": "Terima kasih! Daftar Anda sudah kami terima.",
  "{0} received. You can close this page, or add more below.": "{0} diterima. Anda boleh menutup halaman ini, atau tambah lagi di bawah.",
  "Take away: {0}": "Dihapus: {0}",
  "Message to the pharmacy (if any)": "Pesan untuk apotek (jika ada)", "Example: buy 10 free 1": "Contoh: beli 10 gratis 1",
  "Send {0}": "Kirim {0}", "Send changes": "Kirim perubahan",
  "Medicine": "Obat", "Discount": "Diskon",
  // discount or price
  "Hello {0}! Look at the photo we sent you. For each medicine you have, type the name and your discount or price.": "Halo {0}! Silakan lihat foto yang kami kirim. Untuk setiap obat yang tersedia, ketik nama obat, lalu diskon atau harganya.",
  "Please type the discount: a number from 0 to 100, for example 12.5.": "Silakan isi diskon: angka 0 sampai 100, misalnya 12.5.",
  "Please type the price, for example 230rb or 230.000.": "Silakan isi harga, misalnya 230rb atau 230.000.",
  "Please type the price, for example 12.50.": "Silakan isi harga, misalnya 12.50.",
  "Price": "Harga",
  "per": "per",
  "Discount or price": "Diskon atau harga",
  "Please check the price for {0}.": "Mohon periksa harga untuk {0}.",
  "Best offers": "Penawaran terbaik",
  "All offers": "Semua penawaran",
  "Each medicine is under the supplier with the best offer. Put how many you need, then send.": "Setiap obat ada di bawah supplier dengan penawaran terbaik. Isi jumlahnya, lalu kirim.",
  "The best offers will appear here when suppliers reply. This page updates by itself.": "Penawaran terbaik akan muncul di sini setelah supplier membalas. Halaman ini diperbarui otomatis.",
  "Choose a supplier for {0}": "Pilih supplier untuk {0}",
  "These offers cannot be compared automatically: a discount and a price, or prices for different units. Nothing is ordered until you choose.": "Penawaran ini tidak bisa dibandingkan otomatis: ada diskon dan harga, atau satuannya berbeda. Obat tidak akan dipesan sebelum Anda memilih.",
  "Cheapest price: {0} from {1}": "Harga termurah: {0} dari {1}", "Highest discount: {0} from {1}": "Diskon tertinggi: {0} dari {1}", "Choose": "Pilih",
  "Best is {0} from {1}": "Terbaik {0} dari {1}",
  "Total: {0}": "Total: {0}",
  "price {0}": "harga {0}",
  "Lowest price for {0}, per {1}": "Harga terendah untuk {0}, per {1}",
  "{0} items were bought at a price from the supplier, so they are not in the discount figures.": "{0} item dibeli dengan harga dari supplier, jadi tidak masuk dalam angka diskon.",
  "No discounts for this choice, only prices.": "Tidak ada diskon untuk pilihan ini, hanya harga.",
  // dialogs, setup, login
  "No, go back": "Tidak, kembali", "Cancel": "Batal", "Close": "Tutup", "Save": "Simpan", "Saved": "Tersimpan",
  "Start": "Mulai", "Log in": "Masuk", "Log out": "Keluar",
  "Set up your pharmacy": "Siapkan apotek Anda", "Pharmacy name": "Nama apotek", "Currency sign": "Simbol mata uang",
  "Choose a password (at least 8 characters)": "Buat kata sandi (minimal 8 karakter)", "Password": "Kata sandi",
  "Settings": "Pengaturan", "Orders": "Pesanan", "Suppliers": "Supplier", "Medicines": "Obat", "Reports": "Laporan",
  // the permanent link
  "I am": "Saya", "Choose your name": "Pilih nama Anda",
  "Hello, please save this link. Every time we send a photo of the medicines we need, open it to tell us which ones you have and your discount or price. The link is always the same:\n{0}": "Halo, mohon simpan link ini. Setiap kali kami mengirim foto obat yang dibutuhkan, buka link ini untuk mengisi obat yang tersedia dan diskon atau harganya. Link-nya selalu sama:\n{0}",
  "Today's order will appear here when the first supplier replies.": "Pesanan hari ini akan muncul di sini setelah supplier pertama membalas.", "Today": "Hari ini",
  "Your supplier link": "Link untuk supplier", "Send this link once. Suppliers use the same link every day, and each day gets its own order.": "Kirim link ini sekali saja. Supplier memakai link yang sama setiap hari, dan setiap hari punya pesanan sendiri.",
  "More options": "Pilihan lain", "Change the link": "Ganti link", "Change the link?": "Ganti link?", "Yes, change it": "Ya, ganti",
  "The old link stops working straight away. You will need to send the new link to all your suppliers.": "Link lama langsung tidak berlaku. Anda perlu mengirim link baru ke semua supplier.",
  "The link was changed. Send the new one to your suppliers.": "Link sudah diganti. Kirim link baru ke supplier.",
  "Extra order {0}": "Pesanan tambahan {0}", "Start an extra order with its own link": "Buat pesanan tambahan dengan link sendiri",
  "Suppliers can no longer send offers for this day. The link works again for the next day.": "Supplier tidak bisa lagi mengirim penawaran untuk hari ini. Link bisa dipakai lagi besok.",
  // orders
  "today {0}": "hari ini {0}", "Order {0}": "Pesanan {0}",
  "{0} replied, {1}": "{0} membalas, {1}", "No replies yet": "Belum ada balasan", ", {0} sent": ", {0} terkirim",
  "Closed": "Ditutup", "Open": "Dibuka",
  "Hello, please look at the photo of the medicines we need. Tap this link to tell us which ones you have and your discount or price:\n{0}": "Halo, mohon lihat foto obat yang kami butuhkan. Tekan link ini untuk mengisi obat yang tersedia dan diskon atau harganya:\n{0}",
  "Copied. Now paste it in WhatsApp.": "Tersalin. Sekarang tempel di WhatsApp.", "Copy the link": "Salin link",
  "Send your photos in WhatsApp as usual, then send this link.": "Kirim foto lewat WhatsApp seperti biasa, lalu kirim link ini.",
  "Send link on WhatsApp": "Kirim link lewat WhatsApp", "See what the supplier sees": "Lihat tampilan supplier",
  "Supplier replies": "Balasan supplier", "Send the link to your suppliers": "Kirim link ke supplier", "Send the link again": "Kirim link lagi",
  "sent {0}, {1}": "mengirim {0}, {1}", "not yet": "belum membalas",
  "Add your suppliers first, ": "Tambahkan supplier dulu, ", "so they can tap their name when they open the link.": "supaya mereka bisa memilih namanya saat membuka link.",
  "Add suppliers": "Tambah supplier", "Messages from suppliers": "Pesan dari supplier",
  "Please check {0}": "Mohon periksa {0}",
  "A supplier typed a name that is not in your list. Is it one of yours? We will remember your answer.": "Supplier mengetik nama yang tidak ada di daftar Anda. Apakah ini obat yang sudah ada? Jawaban Anda akan diingat.",
  "How many {0}": "Jumlah {0}", "How many": "Jumlah", "Less": "Kurang", "More": "Tambah", "Unit": "Satuan", "Price for 1": "Harga satuan", "optional": "opsional",
  "{0} after discount": "{0} setelah diskon", "Others: {0}": "Lainnya: {0}",
  "{0} moved to {1}": "{0} dipindah ke {1}", "Buy from {0}": "Beli dari {0}",
  "Put how many you need first.": "Isi jumlah yang dibutuhkan dulu.",
  "Send order to {0}": "Kirim pesanan ke {0}", "Total {0}": "Total {0}", "A supplier": "Supplier", "{0} sent offers": "{0} mengirim penawaran",
  "Hello {0},\n\nWe would like to order:\n\n": "Halo {0},\n\nKami ingin memesan:\n\n",
  "{0}% discount": "diskon {0}%", "\n\nPlease confirm. Thank you.\n": "\n\nMohon konfirmasinya. Terima kasih.\n",
  "Message": "Pesan", "Open WhatsApp": "Buka WhatsApp", "Order for {0}": "Pesanan untuk {0}",
  "The order is saved. Now copy this message and send it to {0}.": "Pesanan sudah disimpan. Sekarang salin pesan ini dan kirim ke {0}.",
  "Press and hold the message to copy it.": "Tekan dan tahan pesan untuk menyalinnya.", "Copy message": "Salin pesan",
  "Cancel this order?": "Batalkan pesanan ini?",
  "The medicines go back to the list. If you already sent the message, please tell {0} too.": "Obat akan kembali ke daftar. Jika pesan sudah terkirim, mohon beri tahu {0} juga.",
  "Yes, cancel it": "Ya, batalkan", "Cancel order": "Batalkan pesanan", "Show message": "Lihat pesan", "Already ordered": "Sudah dipesan", "none": "tidak ada", "Best only": "Terbaik", "Compare all": "Bandingkan semua",
  "Close this order?": "Tutup pesanan ini?",
  "Suppliers can no longer send offers with this link. You can open it again later.": "Supplier tidak bisa lagi mengirim penawaran lewat link ini. Anda bisa membukanya lagi nanti.",
  "Yes, close it": "Ya, tutup", "Open this order again": "Buka lagi pesanan ini", "Close this order": "Tutup pesanan ini",
  "‹ All orders": "‹ Semua pesanan", "Rename": "Ganti nama", "Change the name": "Ganti nama", "Name": "Nama",
  "Everything here is ordered.": "Semua obat di sini sudah dipesan.",
  "Same medicine?": "Obat yang sama?",
  "“{0}” is the same as “{1}”. Please make sure the strength is the same too.": "“{0}” sama dengan “{1}”. Pastikan dosisnya juga sama.",
  "Yes, same medicine": "Ya, obat yang sama", "Type to search your list": "Ketik untuk mencari di daftar", "Search your list": "Cari di daftar",
  "No, add as a new medicine": "Bukan, tambah sebagai obat baru", "Same as {0}": "Sama dengan {0}", "Find in my list": "Cari di daftar saya",
  // suppliers, medicines, settings
  "Change supplier": "Ubah supplier", "Add a supplier": "Tambah supplier", "WhatsApp number": "Nomor WhatsApp",
  "optional, with country code": "opsional, dengan kode negara", "Remove {0}?": "Hapus {0}?",
  "They will no longer be in the list for new orders. Old records stay in your reports.": "Supplier ini tidak akan muncul lagi di pesanan baru. Catatan lama tetap ada di laporan.",
  "Yes, remove": "Ya, hapus", "Remove this supplier": "Hapus supplier ini",
  "Suppliers tap their name from this list when they open your link.": "Supplier memilih namanya dari daftar ini saat membuka link Anda.",
  "Add medicines": "Tambah obat",
  "One medicine on each line, with the strength. You can paste a whole column from Excel.": "Satu obat per baris, lengkap dengan dosisnya. Anda bisa menempel satu kolom dari Excel.",
  "{0} added": "{0} ditambahkan", ", {0} already in the list": ", {0} sudah ada di daftar",
  "Change medicine": "Ubah obat", "Name and strength": "Nama dan dosis", "Other names suppliers use": "Nama lain yang dipakai supplier", "one on each line": "satu per baris",
  "Suppliers will no longer see it as a suggestion. Old records stay in your reports.": "Obat ini tidak akan muncul lagi sebagai saran. Catatan lama tetap ada di laporan.",
  "Remove this medicine": "Hapus obat ini", "Search": "Cari", "Search medicines": "Cari obat", "Also: {0}": "Juga: {0}", "Nothing found.": "Tidak ditemukan.",
  "Showing 60 of {0}. Type above to find the others.": "Menampilkan 60 dari {0}. Ketik di atas untuk mencari yang lain.",
  "Start with {0} common medicines": "Mulai dengan {0} obat umum",
  "These names appear as suggestions while a supplier is typing.": "Nama-nama ini muncul sebagai saran saat supplier mengetik.", "Your list ({0})": "Daftar Anda ({0})",
  "Password changed": "Kata sandi diganti", "Change password": "Ganti kata sandi", "Current password": "Kata sandi sekarang", "New password (at least 8 characters)": "Kata sandi baru (minimal 8 karakter)",
  "Units": "Satuan", "Language": "Bahasa",
  // reports
  "This month": "Bulan ini", "3 months": "3 bulan", "1 year": "1 tahun", "All": "Semua",
  "Nothing here for this period yet. Reports fill up as suppliers reply and you send orders.": "Belum ada data untuk periode ini. Laporan akan terisi saat supplier membalas dan pesanan dikirim.",
  "All medicines": "Semua obat", "Best of all suppliers": "Terbaik dari semua supplier",
  "{0}: average discount for all medicines": "{0}: rata-rata diskon semua obat", "{0}: discount for {1}": "{0}: diskon {1}",
  "Best discount for {0}": "Diskon terbaik untuk {0}", "Average best discount for all medicines": "Rata-rata diskon terbaik semua obat", "Show as a table": "Lihat sebagai tabel", "Order": "Pesanan", "Supplier": "Supplier", "various": "beberapa",
  "Date": "Tanggal", "Quantity": "Jumlah", "Discount %": "Diskon %", "Total after discount": "Total setelah diskon",
  "Download for Excel": "Unduh untuk Excel", "purchases": "pembelian", "Total paid": "Total dibayar", "Show all {0}": "Lihat semua {0}",
  "Saved by discounts": "Hemat dari diskon", "Average discount bought at": "Rata-rata diskon pembelian", "Orders sent": "Pesanan terkirim",
  "{0} of {1} items have no price filled in, so they are not in the totals.": "{0} dari {1} item belum diisi harganya, jadi tidak masuk dalam total.",
  "Discount trend": "Tren diskon", "Average discount offered": "Rata-rata diskon yang ditawarkan", "Replied": "Membalas", "Had the best discount": "Diskon terbaik", "{0} of {1}": "{0} dari {1}",
  "Medicines bought": "Obat yang dibeli", "Bought": "Jumlah", "Last time": "Terakhir", "Highest discount": "Diskon tertinggi", "Everything you bought": "Semua pembelian", "Print": "Cetak",
  // messages from the server
  "Bad request.": "Permintaan tidak valid.", "Not allowed.": "Tidak diizinkan.", "Not found.": "Tidak ditemukan.", "That is too much to send at once.": "Data yang dikirim terlalu banyak.",
  "Please check the price.": "Mohon periksa harganya.", "Please check how many you need.": "Mohon periksa jumlahnya.", "Please check the discount.": "Mohon periksa diskonnya.", "Please check your entry.": "Mohon periksa isian Anda.",
  "Please check the discount for {0}.": "Mohon periksa diskon untuk {0}.",
  "Please type the pharmacy name.": "Silakan isi nama apotek.", "The password needs at least 8 characters.": "Kata sandi minimal 8 karakter.",
  "This link does not work. Please ask the pharmacy for a new link.": "Link ini tidak berlaku. Silakan minta link baru ke apotek.",
  "This order is already closed. Please contact the pharmacy.": "Pesanan ini sudah ditutup. Silakan hubungi apotek.",
  "Please choose your name again.": "Silakan pilih nama Anda lagi.", "Please add at least one medicine.": "Silakan tambahkan minimal satu obat.", "One medicine has no name.": "Ada obat yang belum diberi nama.",
  "That order was not found.": "Pesanan tidak ditemukan.", "The same medicine is in the order twice.": "Ada obat yang sama dua kali dalam pesanan.", "Please choose a unit.": "Silakan pilih satuan.",
  "Something changed: an offer was updated or already ordered. Please check the list and try again.": "Ada perubahan: penawaran diperbarui atau obat sudah dipesan. Mohon periksa daftar dan coba lagi.",
  "Please choose a different medicine.": "Silakan pilih obat lain.", "That medicine was not found.": "Obat tidak ditemukan.", "\"{0}\" is already used by another medicine.": "\"{0}\" sudah dipakai obat lain.",
  "Please type the supplier's name.": "Silakan isi nama supplier.", "Start the phone number with the country code, for example 62 for Indonesia.": "Awali nomor telepon dengan kode negara, misalnya 62 untuk Indonesia.",
  "Please type a name.": "Silakan isi nama.", "{0} is already in your list.": "{0} sudah ada di daftar.",
  "The name {0} is already used. If that supplier was removed, add them again instead.": "Nama {0} sudah dipakai. Jika supplier itu sudah dihapus, silakan tambahkan lagi.",
  "Please type at least one medicine name.": "Silakan isi minimal satu nama obat.", "Please check the dates.": "Mohon periksa tanggalnya.", "The current password is not right.": "Kata sandi sekarang salah.",
  "This is already set up. Please log in.": "Aplikasi sudah disiapkan. Silakan masuk.", "Too many tries. Please wait 15 minutes.": "Terlalu banyak percobaan. Silakan tunggu 15 menit.",
  "That password is not right. Please try again.": "Kata sandi salah. Silakan coba lagi.", "Please log in again.": "Silakan masuk lagi.",
};
export const DICT = { id };

export const tr = (lang, key, ...args) => (DICT[lang]?.[key] ?? key).replace(/\{(\d)\}/g, (_, i) => args[i]);

// The browser pages show one language at a time.
let current = DEFAULT_LANG;
export function setLang(l) {
  current = LANGS[l] ? l : DEFAULT_LANG;
  document.documentElement.lang = current;
}
export const t = (key, ...args) => tr(current, key, ...args);
export const locale = () => (current === "id" ? "id-ID" : "en-GB");
export const count = (n, one) => `${n} ${t(one)}${current === "en" && n !== 1 ? "s" : ""}`;
export const units = (n, u) => `${n} ${t(u).toLowerCase()}` + (current === "en" && n !== 1 ? (/(x|s|ch|sh)$/i.test(u) ? "es" : "s") : "");
export const fmtDate = (ms, o = { day: "numeric", month: "short", year: "numeric" }) => new Date(ms).toLocaleDateString(locale(), o);

// Rupiah has no cents, and "12.500" means twelve thousand five hundred.
const whole = (cur) => /^(rp|idr)\.?$/i.test(cur);
export const fmtPrice = (cents, cur) => {
  const d = whole(cur) ? 0 : 2;
  return (cents / 100).toLocaleString(d ? "en" : "id-ID", { minimumFractionDigits: d, maximumFractionDigits: d });
};
export const money = (cents, cur) => (cur ? cur + " " : "") + fmtPrice(cents, cur);
// Returns cents, or null when it is empty or not a price. Rupiah also accepts 230rb, 230k, 1,5jt.
export function parsePrice(text, cur) {
  const s = String(text).trim().toLowerCase();
  if (whole(cur)) {
    const m = /^(?:rp\.?\s*)?([\d.,]+)\s*(rb|ribu|k|jt|juta)?$/.exec(s);
    if (!m) return null;
    const n = m[1], x = { rb: 1e3, ribu: 1e3, k: 1e3, jt: 1e6, juta: 1e6 }[m[2]];
    const grouped = /^\d{1,3}(\.\d{3})+$/.test(n);
    let v = null;
    if (/^\d{1,10}$/.test(n)) v = +n * (x || 1);
    else if (grouped && x !== 1e6) v = +n.replaceAll(".", "") * (x || 1);
    else if (x && /^\d{1,6}[.,]\d{1,3}$/.test(n)) v = Math.round(+n.replace(",", ".") * x);
    return v == null || v > 1e10 ? null : v * 100;
  }
  const v = s.replace(",", ".");
  return /^\d{1,8}(\.\d{0,2})?$/.test(v) ? Math.round(+v * 100) : null;
}
// A supplier who types 230 almost certainly means 230rb.
export const tooSmall = (cents, cur) => cents < (whole(cur) ? 100000 : 1);
export const isRupiah = whole;

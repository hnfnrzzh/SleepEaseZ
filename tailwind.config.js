/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./templates/**/*.html",
    "./static/js/**/*.js"
  ],
 theme: {
  extend: {
    colors: {
      'sage': '#8FB996',        // Hijau Sage untuk tombol & elemen aksi
      'mint': '#B4E4C9',        // Hijau Mint untuk teks highlight & aksen cerah
      'forest': '#2A5D3F',      // Hijau Hutan untuk latar belakang section
      'dark-forest': '#1E3A28', // Hijau paling gelap untuk latar utama
    }
  },
},
  plugins: [],
}
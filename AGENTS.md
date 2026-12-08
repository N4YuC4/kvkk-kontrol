# AGENTS.md — 03-web-gelistirme-yapay-zeka (Web Geliştirme; Yapay Zeka Projesi)

> Bu dosya kod ajanları için proje bağlamıdır (amaç, aşamalar, teslim). Kullanıcıya dönük `README.md`, proje geliştirilmeye başlandığında yazılacaktır.

## Proje Tanımı
Software Persona programının 3. projesi. Eğitimde kazanılan web bilgileriyle bir web uygulaması geliştirilir; geliştirme sürecinde en az bir AI asistanı kullanılır.

## Teknoloji Seçenekleri
- **Framework:** React (Vite), Vue.js, Angular, Svelte/SvelteKit, Remix, Nuxt veya diğerleri
- **Stil:** Tailwind CSS, Bootstrap 5 veya saf CSS
- **Veri saklama:** LocalStorage
- **IDE:** VS Code, Cursor, WebStorm veya Antigravity (AI eklentisi destekli)
- **Yayın:** Netlify, GitHub Pages, Vercel veya benzeri platform

## Uygulama Adımları
1. **Teknoloji seçimi** — JavaScript çerçevesi seçilir, LocalStorage ile veri saklanır
2. **AI aracı seçimi** — Claude, ChatGPT, GitHub Copilot, Cursor, Gemini gibi en az bir AI asistanı
3. **Kurulum ve ortam** — Seçilen çatı kurulumu (ör. `npm create vite@latest`), IDE ayarları, CSS kütüphanesi kurulumu
4. **AI ile planlama** — Uygulama fikri, ekranlar ve veri modeli AI ile birlikte planlanır
5. **Geliştirme** — AI'den bileşen üretimi, hata ayıklama, kod açıklama ve stil önerisi alınır
6. **Fikir üretme** — Örnek: kelime defteri, harcama ekleme formu, okunabilir/okunuyor/bitti kanbanı
7. **Dokümantasyon ve teslim** — README, en az 1 ekran görüntüsü, GitHub public deposu, canlı yayında link

## Teslim Şartları
- Canlı web sitesi (Netlify/Vercel/GitHub Pages)
- Public GitHub deposu
- README: proje açıklaması, kurulum adımları, kullanılan teknolojiler, AI kullanım aşamaları
- En az 1 ekran görüntüsü

## Referans
Orijinal yönerge: `../docs/Web Geliştirme; Yapay Zeka Proje Yönergesi.2026..pdf`

## Örnek Komut
```bash
npm create vite@latest . -- --template react-ts
npm install
npm run dev
```
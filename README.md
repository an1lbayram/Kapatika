# ⏰ Kapatika - Windows Otomatik Kapatma Zamanlayıcısı

![Electron](https://img.shields.io/badge/Electron-Latest-47848F?logo=electron)
![React](https://img.shields.io/badge/React-18-blue?logo=react)
![MUI](https://img.shields.io/badge/MUI-5-007FFF?logo=mui)
![Vite](https://img.shields.io/badge/Vite-Ready-646CFF?logo=vite)
![License](https://img.shields.io/badge/License-MIT-green)

**Kapatika**, Windows bilgisayarınızın belirli bir süre veya saat sonunda otomatik ve güvenli şekilde kapatılmasını sağlayan modern bir masaüstü zamanlayıcı uygulamasıdır. **Electron**, **React**, **Material-UI (MUI)** ve **Vite** altyapısıyla geliştirilmiştir.

🌐 *Read this in [English](README.en.md).*

---

## ✨ Özellikler

- ⏳ **Canlı Geri Sayım & İlerleme Çubuğu:** Aktif zamanlayıcılar için dijital saat ve görsel dolum çubuğu.
- ⚡ **Hızlı Süre Butonları:** 15 dk, 30 dk, 45 dk, 1 saat gibi hazır butonlarla tek tıkla zamanlama.
- 🔄 **Akıllı Girdi ve Senkronizasyon:** Süre tekerleği ile serbest metin girişi (`90`, `600s`, `10m`, `1h30m`, `2h15m10s`) çift yönlü senkronize çalışır.
- 🛑 **Güvenli İptal Seçeneği:** Başlatılmış olan kapatma işlemini dilediğiniz an tek tıkla iptal etme.
- 🎨 **Modern Glassmorphism Tasarım:** Şık karanlık tema, göz yormayan renk paleti ve tepkisel arayüz.
- 🛡️ **Sistem Güvenliği:** Kapatma komutları yalnızca Electron **Main Process** içinden güvenli IPC ile çağrılır (`shutdown.exe`).

---

## 💻 Sistem Gereksinimleri

1. **Windows 10 veya Windows 11**
2. **Node.js** (v24 veya üzeri): [Node.js İndir](https://nodejs.org/)
3. **Git**: [Git İndir](https://git-scm.com/)

---

## 🚀 Kolay Kurulum

Windows'ta PowerShell veya CMD açın ve projeyi indirip bağımlılıkları kurun:

```bash
git clone https://github.com/an1lbayram/Kapatika.git
cd Kapatika
npm install
```

`package.json` içindeki betikleri çalıştırmak için:

| Betik | Komut | Açıklama |
| --- | --- | --- |
| Geliştirme | `npm run dev` | Uygulamayı geliştirici modunda başlatır. |
| Derleme | `npm run build` | Uygulamanın dağıtım dosyalarını derler. |
| Test | `npm run test` | Vitest testlerini çalıştırır. |
| Lint | `npm run lint` | ESLint denetimini çalıştırır. |
| Dağıtım | `npm run dist` | Windows kurulum ve taşınabilir paketlerini oluşturur. |

`npm run dist` çıktıları `release/` klasörüne yazılır.

---

## 📄 Lisans

Bu proje [MIT Lisansı](LICENSE) ile lisanslanmıştır.

**Geliştirici:** [Anıl Bayram](https://an1lbayram.vercel.app/) | [GitHub](https://github.com/an1lbayram)

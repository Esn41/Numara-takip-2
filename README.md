# Numara Takip - Realtime Database Sürümü

Bu paket, Firebase Realtime Database ile çalışır. Kart eklemeden kullanman için hazırlandı.

## Firebase'de yapılacaklar

1. Authentication > Anonymous: Enabled olmalı.
2. Realtime Database oluşturulmuş olmalı.
3. Realtime Database > Rules sekmesine gir.
4. `database.rules.json` dosyasındaki kuralları yapıştır ve Publish de.

## GitHub'a yükleme

ZIP'i iPhone'da aç. İçindeki dosyaların tamamını GitHub reposuna yükle:
- index.html
- app.js
- style.css
- firebase-config.js
- manifest.webmanifest
- sw.js
- icons klasörü

## Netlify

Netlify > Add new site > Import from GitHub > numara-takip reposunu seç > Deploy.

## Kullanım

1. İki kişi de siteyi açar.
2. İki kişi de kendi numarasını 905... formatında kaydeder.
3. Bir kişi diğerine istek gönderir.
4. Karşı taraf kabul eder.
5. İki taraf da "Konumu paylaş" butonuna basar.

Bu uygulama izinsiz takip yapmaz. Sadece iki taraf kabul edince çalışır.

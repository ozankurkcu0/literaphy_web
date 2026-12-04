# Bugün — iPhone uygulaması

`/mypanel/bugun` planlayıcısını gerçek bir iOS uygulaması olarak açan
[Capacitor](https://capacitorjs.com) kabuğu. Uygulamanın içinde
`https://www.literaphy.com/mypanel/bugun` çalışır. Siteye yapılan her
güncelleme uygulamaya kendiliğinden gelir, uygulamayı yeniden kurmak
gerekmez. Mağazaya konmaz, sadece kendi telefonuna Xcode ile kurulur.

Uygulamanın kendine ait olanlar şunlar: ikon, açılış ekranı, internet
yokken çıkan sayfa (`www/offline.html`), işaretlemede gerçek titreşim
(Haptics) ve tam ekran görünüm.

## Gerekenler (bir kerelik)

1. **Xcode**: Mac App Store'dan ücretsiz indir, bir kez açıp ek bileşenleri kurmasına izin ver.
2. **Node.js**: [nodejs.org](https://nodejs.org) adresinden LTS sürümü (`node -v` ile 20 veya üstü olduğunu kontrol et).
3. **Apple ID**: Xcode → Settings → Accounts → `+` → Apple ID ile giriş yap.

## Kurulum

Terminalde:

```bash
git clone https://github.com/ozankurkcu0/literaphy_web.git
cd literaphy_web/mobile
npm install
npx cap sync ios
npx cap open ios
```

Xcode açılınca:

1. Soldaki listeden **App** projesine, sonra **App** hedefine (target) tıkla → **Signing & Capabilities** sekmesi.
2. **Team** kısmından kendi adını (Personal Team) seç.
   "Bundle identifier is not available" derse **Bundle Identifier**'ı örneğin `com.ozan.bugun` yap.
3. iPhone'u kabloyla Mac'e bağla. Telefonda "Bu bilgisayara güven" de.
   iOS 16 ve sonrasında **Ayarlar → Gizlilik ve Güvenlik → Geliştirici Modu**'nu aç (telefon yeniden başlar).
4. Xcode'un üstündeki cihaz menüsünden kendi iPhone'unu seç ve **▶ Run**'a bas.
5. İlk açılışta telefon "Güvenilmeyen Geliştirici" derse:
   **Ayarlar → Genel → VPN ve Cihaz Yönetimi** → Apple ID'ne dokun → **Güven**.

Uygulama açılınca bir kez panel şifrenle giriş yaparsın. Oturum 30 gün açık kalır.

## Süre notu

- **Ücretsiz Apple ID** ile kurulan uygulama **7 gün** sonra açılmaz hâle gelir.
  Telefonu bağlayıp Xcode'da tekrar **▶ Run**'a basman yeterli (verilerin sitede olduğu için hiçbir şey kaybolmaz).
- **Apple Developer Program** ($99/yıl) ile kurulum 1 yıl geçerli olur. İstersen TestFlight ile kablosuz da kurabilirsin.

## Değişiklik yaparken

- Sayfanın kendisi (`src/components/bugun/DayPlanner.tsx`) sitede güncellenir, uygulamaya bir şey yapmak gerekmez.
- `capacitor.config.json`, ikon veya `www/` değişirse: `npx cap sync ios`, ardından Xcode'da ▶ Run.
- İkon: `ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png` (1024×1024).

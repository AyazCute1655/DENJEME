# EkmekSMP

GitHub Pages için hazırlanmış, tamamen Türkçe Minecraft sunucu sitesi.

## Yerel çalıştırma

```bash
cd ekmek-smp
python3 -m http.server 8080
```

Tarayıcıdan `http://localhost:8080` adresini açın.

## Kalıcı veritabanı kurulumu

1. Supabase üzerinde yeni bir proje oluşturun.
2. SQL Editor'a `supabase.sql` dosyasının içeriğini çalıştırın.
3. Supabase Authentication > Users bölümünden bir kullanıcı oluşturun.
4. Authentication > Sign In / Providers bölümünden Anonymous Sign-Ins özelliğini etkinleştirin. Bu, yazı ve yorum sahipleri için kişisel bilgi toplamadan bir oturum oluşturur.
5. SQL Editor'da yöneticiyi tanımlayın:
   ```sql
   update public.profiles set is_admin = true
   where id = 'KULLANICI-UUID';
   ```
6. Supabase Project Settings > API bölümünden `Project URL` ve `anon` / `publishable` anahtarını alın.
7. `config.js` içindeki `supabaseUrl` ve `supabaseAnonKey` alanlarını doldurun.
8. GitHub Pages'te yayınlayın.

## Güvenlik

- `service_role` anahtarı yalnızca sunucu tarafında tutulur; proje dosyalarına eklenmez.
- Yetkili girişi Supabase Auth hesabı ve `profiles.is_admin` rolüyle doğrulanır; ortak parola istemci koduna eklenmez.
- Başvuru, destek ve şikâyet gönderileri ile yorumlar herkese açık, dar kapsamlı veritabanı görünümlerinden okunur. Kanıt bağlantıları ve yönetim tabloları yalnızca yetkililere açıktır.
- Gönderi sahipleri ve görünen kullanıcı adları, Supabase anonim oturumundan sunucu tarafında atanır; gönderi/yetkili durum izinleri RLS ve veritabanı tetikleyicileriyle korunur.
- Boş gönderi, hızlı tekrar ve yaygın e-posta/telefon/IP biçimleri sunucu tarafında engellenir. Bu kontroller kişisel bilgilerin her türünü kesin olarak tespit edemez; herkese açık metne özel bilgi yazılmamalıdır.
- Gönderi ve yorumlar 24 saat sonra `pg_cron` ile silinir; zamanlanmış iş beş dakikada bir çalışır.

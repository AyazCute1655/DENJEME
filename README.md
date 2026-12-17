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
4. SQL Editor'da yöneticiyi tanımlayın:
   ```sql
   update public.profiles set is_admin = true
   where id = 'KULLANICI-UUID';
   ```
5. Supabase Project Settings > API bölümünden `Project URL` ve `anon` / `publishable` anahtarını alın.
6. `config.js` içindeki `supabaseUrl` ve `supabaseAnonKey` alanlarını doldurun.
7. GitHub Pages'te yayınlayın.

## Güvenlik

- `service_role` anahtarı yalnızca sunucu tarafında tutulur; proje dosyalarına eklenmez.
- Yetkili girişi Supabase Auth hesabı ve `profiles.is_admin` rolüyle doğrulanır; ortak parola istemci koduna eklenmez.
- Yetkili başvuruları, destek talepleri ve şikâyetler RLS ile yalnızca yetkili hesaplara gösterilir.
- Başvurular 24 saat sonra `pg_cron` ile otomatik olarak silinir.
- Gerçek zamanlı güncelleme Supabase Realtime üzerinden sağlanır.

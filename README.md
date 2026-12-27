# Kurdish Group · کوردش گروپ

کۆمەڵگەیەکی کوردی بە دیزاینی RTL، بۆ ئەندامبوون، هاوبەشکردنی پۆست و وێنە، لایک و کۆمێنت، گفتوگۆی ڕاستەوخۆ و ئاگادارکردنەوە. پڕۆژەکە HTML/CSS/JavaScript ـی سادەیە؛ backend ـەکە Supabase ـە و بڵاوکردنەوەکە لە GitHub Pages بە GitHub Actions دەکرێت.

## ڕێکخستنی Supabase

1. لە Supabase پڕۆژەیەکی نوێ دروست بکە (پلانی بەخۆڕایی بۆ دەستپێکردن بەسە؛ سنوور و مەرجەکانی پلانی ئێستا بپشکنە).
2. لە **SQL Editor** ـدا ناوەڕۆکی [`supabase/schema.sql`](supabase/schema.sql) جێبەجێ بکە. ئەمە خشتەکان، RLS، policy، storage bucket و trigger ـەکان دروست دەکات.
3. لە **Project Settings → API**، Project URL و `anon`/publishable key ـی گشتی وەربگرە و لە [`config.js`](config.js) دایبنێ:

   ```js
   window.KG_SUPABASE_URL = "https://YOUR-PROJECT.supabase.co";
   window.KG_SUPABASE_ANON_KEY = "YOUR-PUBLIC-ANON-KEY";
   ```

   `config.js` بە گشتی دەردەکەوێت. تەنها URL و کلیلی گشتیی anon/publishable دابنێ؛ **service_role key، password یان هیچ کلیلی نهێنی لێرە دانەنێ**. پاراستنی داتا پشت بە RLS ـە.
4. لە **Authentication → URL Configuration**، ئەم Site URL ـە دابنێ و وەک Redirect URL زیاد بکە:

   `https://asarbaxtyar998-boop.github.io/Kurdish-Group/`

   بۆ تاقیکردنەوەی ناوخۆیی، `http://localhost:8000/**` ـیش وەک Redirect URL زیاد بکە. دەتوانیت لە ڕێکخستنی Auth ـدا پشتڕاستکردنەوەی ئیمەیڵ چالاک بهێڵیت.
5. بۆ دامەزراندنی یەکەم ئەدمین، پڕۆفایلی بەکارهێنەرە مەبەستدارەکە دروست بکە و ئیمەیڵەکەی پشتڕاست بکەرەوە. پاشان [`supabase/bootstrap-admin.sql`](supabase/bootstrap-admin.sql) لە SQL Editor ـدا وەک خاوەنی پڕۆژە جێبەجێ بکە: ناونیشانی نموونەیی ئیمەیڵ بگۆڕە بە ئیمەیڵی پشتڕاستکراوەی ئەدمینی مەبەستدار. ئەم ڕێکارە تەنها لە SQL ـی متمانەپێکراوی خاوەنی داتابەیسە؛ لە کاتی transaction ـدا trigger ـەکە بۆ هەمان کار تەنها ناچالاک دەکات و پێش `COMMIT` دووبارە چالاکی دەکات. ئەگەر هەڵەیەک ڕوویدا، transaction ـەکە rollback دەبێت. هەرگیز ئەم bypass ـە لە وێبسایت یان API ـدا بەکارمەهێنە.

## بڵاوکردنەوە لە GitHub Pages

1. لە repository ـدا **Settings → Pages → Build and deployment → Source** بکە بە **GitHub Actions**.
2. پشکنین بکە `config.js` ڕێکخراوە، پاشان commit/push بکە بۆ `main`. فایلەکانی `.github/workflows/pages.yml` بە شێوەی خۆکار سایتەکە بڵاو دەکاتەوە. دەتوانیت لە **Actions** دۆخی بڵاوکردنەوە ببینیت.
3. ناونیشانی سایت:

   `https://asarbaxtyar998-boop.github.io/Kurdish-Group/`

Repository ـەکە گشتییە تا GitHub Pages بەبێ پلانی پارەدان بەردەست بێت. Supabase خزمەتگوزارییەکی جیاوازە و سنووری پلانی بەخۆڕایی هەیە؛ هیچ بەڵێنێک لەسەر بەردەوامبوونی بێسنوور یان بێوەستانی پلانی بەخۆڕایی نییە.

## تاقیکردنەوەی ناوخۆیی

دوای ڕێکخستنی `config.js`، لە ڕەگی پڕۆژەکە:

```sh
python3 -m http.server 8000
```

پاشان `http://localhost:8000` بکەرەوە. وێبسایت لە شێوازی بێ‌ڕێکخستنیش دەکرێتەوە، بەڵام کاریگەرییەکانی ئەکاونت و داتا پێویستیان بە Supabase و جێبەجێکردنی schema هەیە.

## تایبەتمەندی و سنوورەکان

- چوونەژوورەوە/دروستکردنی هەژمار بە Supabase Auth؛ پڕۆفایل و وێنەی ئەندام.
- پۆست و وێنە، لایک، کۆمێنت، لیستی ئەندامان، چاتی Realtime و ئاگادارکردنەوەی لایک/کۆمێنت.
- پانێڵی بەڕێوەبەر بۆ گۆڕینی ڕۆڵی ئەندام و سڕینەوەی پۆستی نادروست.
- وێنەکان لە bucket ـی گشتی `community-images` هەڵدەگیرێن؛ upload تەنها بە ئەندامی چووەژوورەوە و لە ناو فۆڵدەری ID ـی خۆیەوە دەکرێت؛ قەبارە سنووردارە بە ٥ مێگابایت.
- چاتی گشتی تەنها بۆ ئەندامانی چووەژوورەوەیە. گۆڕینی ڕۆڵ لە لایەنی داتابەیسەوە بە RLS و trigger پارێزراوە؛ پەڕەکە خۆی متمانەپێکراو نییە.

ئەم وێبسایتە خزمەتگوزاری دەرەکیی Supabase بەکاردهێنێت بۆ login، دیتابەیس، storage و realtime؛ GitHub Pages بە تەنها backend نییە. بەبێ `config.js` ـی دروست و schema ـی جێبەجێکراو، وێبسایتەکە دیمۆی دیزاینە و داتای ڕاستەقینە ناپارێزێت.

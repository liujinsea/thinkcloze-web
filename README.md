# ThinkCloze

这是一个纯静态网页版本，直接用 GitHub Pages 发布即可，不需要安装依赖。

## 发布方式

1. 把本文件夹上传到一个 GitHub repository。
2. 确认 `index.html` 在仓库根目录。
3. 在 GitHub 仓库中进入 `Settings` -> `Pages`。
4. `Source` 选择 `Deploy from a branch`。
5. Branch 选择 `main`，Folder 选择 `/root`。
6. 保存后等待 GitHub 生成网址。

## 文件说明

- `index.html` 为托福与 SAT 练习入口。
- `toefl-reading/` 为托福阅读 Complete the Words 练习页面。
- `.env.example`: Supabase 环境变量示例。
- `scripts/build-config.js`: 根据 `.env` 或 Vercel 环境变量生成 `config.js`。
- `supabase/schema.sql`: Supabase 数据表、RLS 策略和触发器 SQL。
- `vercel.json`: Vercel 静态部署配置。

## 使用提示

从首页进入托福阅读填空，打开本地 Complete the Words JSON 题库。按考试月份、日期、卷别和 Module 选择篇章，直接在原文中填空。提交后可核对逐空结果。题库和答题数据由当前浏览器读取和处理。

题库为 JSON 数组。每篇包括 `id`、`date`（YYYY-MM-DD）、`form`（卷别字母，缺失时为空字符串）、`module`、`questionStart`、`title`、`text` 和 `answers`。在 `text` 中以 `{}` 标记原题隐藏的字母，并在 `answers` 中按顺序列出缺失字母。

## Supabase 设置

本项目已接入 Supabase Auth 和答题记录保存。浏览器端只使用 publishable key，不要填写 service_role key。

1. 复制 `.env.example` 为 `.env`。
2. 在 `.env` 中填写：
   - `SUPABASE_URL`
   - `SUPABASE_PUBLISHABLE_KEY`
3. 打开 Supabase 控制台，进入 `SQL Editor`。
4. 运行 `supabase/schema.sql` 中的全部 SQL，创建：
   - `profiles`
   - `set_submissions`
   - `blank_answer_records`
5. 如果希望注册成功后立刻保持登录，请在 Supabase Auth 设置中关闭 email confirmation；如果开启邮箱验证，用户需要先完成邮件确认。

## 本地测试

```bash
npm run build
python3 -m http.server 8000
```

然后访问 `http://localhost:8000`。

## Vercel 部署

在 Vercel 项目设置中添加环境变量：

- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY`

项目已包含 `vercel.json`，Vercel 会运行 `npm run build` 并生成 `config.js`。部署完成后，Supabase Auth 的 URL 设置中需要加入你的 Vercel 域名。

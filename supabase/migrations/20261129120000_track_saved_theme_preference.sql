alter table public.tbl_user_setting
  add column if not exists theme_saved boolean not null default false;

update public.tbl_user_setting
set theme_saved = true
where theme <> '{}'::jsonb
  and theme <> '{
    "mode": "light",
    "preset": "paper",
    "colors": {
      "primary": "#6941c6",
      "secondary": "#73726e",
      "background": "#fbfbfa",
      "surface": "#ffffff",
      "text": "#37352f",
      "muted": "#73726e",
      "border": "#8f8e8a",
      "success": "#2f7d4f",
      "warning": "#8a5a00",
      "error": "#c4332d",
      "info": "#6941c6"
    }
  }'::jsonb;

# AuraCommerce

Source for the AuraCommerce storefront and merchant dashboard.

## Contents

- `index.html`, `login.html`, `privacy.html`: customer and merchant pages
- `css/`, `js/`, `assets/`: frontend styles, scripts, and product images
- `backend/`: PHP API endpoints and database setup

## Configuration

Use `.env.example` as a list of configuration variables and set them in the
hosting environment or local PHP server; the application does not load `.env`
files itself. The database installer can also store database settings in
`backend/db_credentials.json`. Never commit that file or any provider secrets.

The database installer can create the application's schema. Configure database
credentials before running it. Payment processing, Google sign-in, and password
recovery require their respective provider settings.

## Local development

Run the site through a PHP-capable web server so the backend endpoints work.
For example, with PHP installed:

```sh
php -S 127.0.0.1:8080
```

Then open `http://127.0.0.1:8080`.

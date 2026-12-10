// Aplica el tema y el idioma guardados antes de pintar la página.
try {
  if (localStorage.getItem('cb-theme') === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
  var idioma = localStorage.getItem('cb-lang');
  if (idioma) document.documentElement.setAttribute('lang', idioma);
} catch (e) {}

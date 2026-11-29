// Escapa los caracteres que podrían inyectar HTML/JS cuando un valor que
// viene de afuera (nombre de evento, título/artista de una canción buscada
// en iTunes, nombre de usuario) se interpola directo en una página HTML
// generada acá — sin esto, un nombre de evento como "<script>…</script>"
// se ejecutaría en el navegador de quien ve esa página (display.controller.js,
// checkout.controller.js, auth.controller.js la usaban cada uno con su
// propia copia idéntica; factorizada acá para que no se desincronicen).
function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[c]));
}

module.exports = { escapeHtml };

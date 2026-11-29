const { escapeHtml } = require('../../src/utils/escapeHtml');

describe('escapeHtml', () => {
  test('escapa los 5 caracteres peligrosos de HTML', () => {
    expect(escapeHtml(`<script>alert('hola')</script> & "comillas"`)).toBe(
      '&lt;script&gt;alert(&#39;hola&#39;)&lt;/script&gt; &amp; &quot;comillas&quot;',
    );
  });

  test('deja intacto un texto normal, sin caracteres especiales', () => {
    expect(escapeHtml('Fiesta de Fin de Año - DJ Pajarete')).toBe(
      'Fiesta de Fin de Año - DJ Pajarete',
    );
  });

  test('no revienta con null/undefined, devuelve string vacío', () => {
    expect(escapeHtml(null)).toBe('');
    expect(escapeHtml(undefined)).toBe('');
  });

  test('convierte a texto cualquier valor no-string (ej. un número)', () => {
    expect(escapeHtml(123)).toBe('123');
  });
});

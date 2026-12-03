/* Ayuda: muestra el manual (manual/manual.html) dentro de una ventana */
MKS.app({ id: 'help', name: 'Ayuda y manual', icon: 'help', single: true, desktop: 12, cat: 'Sistema', open() {
  const w = MKS.win({ title: 'Ayuda y manual de MKS Desktop', icon: 'help', w: 760, h: 520 });
  w.bd.innerHTML = '<iframe src="manual/manual.html" style="flex:1;border:0;background:#fff"></iframe>';
  w.menu([['Archivo', [['Abrir manual en otra pestaña', '', () => window.open('manual/manual.html', '_blank')], ['Cerrar', '', () => w.close()]]]]); return w;
} });

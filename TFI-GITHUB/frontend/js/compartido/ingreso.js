// Siembra granos sobre el trazo y los acerca en espiral hasta cerrar la figura.
(function () {
  var reducido = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var trazo = document.getElementById("atlas-trazo");
  var marco = document.querySelector(".atlas-marco");
  var lienzo = document.querySelector(".atlas-arena");
  var figura = document.querySelector(".atlas-figura");
  if (!trazo || !marco || !lienzo || !figura || reducido) {
    return;
  }

  var caja = figura.getAttribute("viewBox").trim().split(/[\s,]+/).map(Number);
  var origenX = caja[0];
  var origenY = caja[1];
  var ancho = caja[2];
  var alto = caja[3];
  var mapaAncho = Math.ceil(origenX + ancho);
  var mapaAlto = Math.ceil(origenY + alto);
  var total = 7000;
  var viaje = 6000;
  var fuera = document.createElement("canvas");
  fuera.width = mapaAncho;
  fuera.height = mapaAlto;
  var copia = fuera.getContext("2d");
  copia.fill(new Path2D(trazo.getAttribute("d")), "evenodd");
  var pixel = copia.getImageData(0, 0, mapaAncho, mapaAlto).data;
  var puntos = [];
  var y;
  var x;
  for (y = 0; y < mapaAlto; y += 2) {
    for (x = 0; x < mapaAncho; x += 2) {
      var marca = false;
      var dy;
      var dx;
      for (dy = 0; dy < 2 && !marca; dy += 1) {
        for (dx = 0; dx < 2; dx += 1) {
          if (pixel[((y + dy) * mapaAncho + (x + dx)) * 4 + 3] > 150) {
            marca = true;
          }
        }
      }
      if (!marca) {
        continue;
      }
      puntos.push({
        x: x + 1,
        y: y + 1,
        radio: 0.7 + Math.random() * 0.65,
        fase: Math.random() * Math.PI * 2
      });
    }
  }
  if (!puntos.length) {
    figura.style.opacity = "1";
    return;
  }

  var centroX = origenX + ancho / 2;
  var centroY = origenY + alto / 2;
  var borde = ancho / 2;
  var techo = alto / 2;
  var i;
  for (i = 0; i < puntos.length; i += 1) {
    var p = puntos[i];
    p.ang = Math.atan2(p.y - centroY, p.x - centroX);
    p.radioFinal = Math.hypot(p.x - centroX, p.y - centroY);
  }
  puntos.sort(function (a, b) {
    return a.ang - b.ang;
  });
  for (i = 0; i < puntos.length; i += 1) {
    var grano = puntos[i];
    var vuelta = i / puntos.length;
    grano.espera = (i % 11) * 45;
    grano.angInicio = grano.ang + (0.45 + vuelta * 1.4) * Math.PI * 2;
    grano.radioInicio = borde + (1 - vuelta) * (techo - borde);
  }

  var ctx = lienzo.getContext("2d");
  var inicio = performance.now();

  function cubrir() {
    var medida = marco.getBoundingClientRect();
    var densidad = window.devicePixelRatio || 1;
    // En una pantalla grande el lienzo se dibuja con más puntos para que el trazo no se vea blando.
    if (medida.width >= 640) densidad = Math.max(densidad, 2);
    densidad = Math.min(densidad, medida.width >= 640 ? 3 : 2);
    var pxAncho = Math.max(1, Math.round(medida.width * densidad));
    var pxAlto = Math.max(1, Math.round(medida.height * densidad));
    if (lienzo.width !== pxAncho || lienzo.height !== pxAlto) {
      lienzo.width = pxAncho;
      lienzo.height = pxAlto;
    }
    var escala = Math.max(pxAncho / ancho, pxAlto / alto);
    var sobra = pxAlto - alto * escala;
    ctx.setTransform(escala, 0, 0, escala, (pxAncho - ancho * escala) / 2 - origenX * escala, (sobra > 0 ? sobra / 2 : 0) - origenY * escala);
    var tinta = getComputedStyle(document.documentElement).getPropertyValue('--figura').trim();
    ctx.fillStyle = tinta || '#ffffff';
  }

  function suave(t) {
    return t * t * (3 - 2 * t);
  }

  function cuadro(ahora) {
    var transcurrido = ahora - inicio;
    cubrir();
    ctx.clearRect(origenX, origenY, ancho, alto);
    var n;
    for (n = 0; n < puntos.length; n += 1) {
      var grano = puntos[n];
      var t = (transcurrido - grano.espera) / viaje;
      if (t <= 0) {
        continue;
      }
      if (t > 1) {
        t = 1;
      }
      var e = suave(t);
      var ang = grano.angInicio + (grano.ang - grano.angInicio) * e;
      var radio = grano.radioInicio + (grano.radioFinal - grano.radioInicio) * e;
      var px = centroX + Math.cos(ang) * radio;
      var py = centroY + Math.sin(ang) * radio;
      if (px < origenX - 30 || py < origenY - 30 || px > origenX + ancho + 30 || py > origenY + alto + 30) {
        continue;
      }
      if (e < 1) {
        var ladeo = Math.sin(e * 9 + grano.fase) * (1 - e) * 8;
        px += Math.cos(ang + Math.PI / 2) * ladeo;
        py += Math.sin(ang + Math.PI / 2) * ladeo;
      }
      ctx.globalAlpha = 0.4;
      ctx.beginPath();
      ctx.arc(px, py, grano.radio * 1.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(px, py, grano.radio, 0, Math.PI * 2);
      ctx.fill();
    }
    if (transcurrido >= 6400) {
      var cruce = (transcurrido - 6400) / 600;
      if (cruce > 1) {
        cruce = 1;
      }
      figura.style.opacity = String(cruce);
      lienzo.style.opacity = String(1 - cruce);
    }
    if (transcurrido < total) {
      requestAnimationFrame(cuadro);
    } else if (transcurrido >= total) {
      figura.style.opacity = "1";
      lienzo.style.opacity = "0";
    }
  }

  var tintaInicio = getComputedStyle(document.documentElement).getPropertyValue('--figura').trim();
  ctx.fillStyle = tintaInicio || '#ffffff';
  requestAnimationFrame(cuadro);
})();

# La ruta del Movoi

Abre `index.html` con Chrome o Edge y pulsa **Jugar**. La partida funciona sin conexión y requiere WebGL 2. Si usas la versión ZIP, extrae primero la carpeta completa y mantén `assets`, `style.css` e `index.html` juntos.

## Controles

- Las flechas y WASD te mueven en cuatro direcciones. Espacio avanza un paso.
- En una pantalla táctil puedes deslizar el dedo, tocar la escena para avanzar o usar las flechas de la pantalla.
- Esc o P pausa y reanuda. M activa y silencia el sonido.

Cada nueva fila suma un paso. Espera en la nieve blanca hasta que veas un hueco para cruzar los caminos de nieve compactada. Los surcos y las huellas marcan por dónde pasan los animales. El tráfico acelera con cada nuevo paso y cada camino tiene su propio ritmo. Puedes retroceder hasta cuatro filas, pero el tráfico mantiene la dificultad que alcanzaste en esa partida.

Hay una moneda en cada tramo de diez pasos. Cinco monedas activan un escudo que absorbe un choque. Cruza los ríos por las pasarelas de madera, incluso si tienes un escudo.

El navegador guarda el récord, el oro, las cinco mejores partidas terminadas y tu preferencia de sonido. La clasificación es local y está separada de las cuentas de Silkroad Latino. Al terminar puedes descargar una imagen del resultado o compartir tu marca.

## Desarrollo

El juego compilado ya está en `assets/game.js`. Para editar la lógica de `src`, usa Node.js 22, ejecuta `npm install` y después `npm run build`. Ejecuta `node --test tests/route.test.js` para probar las reglas.

Los modelos animados, objetos de Navidad, pinos, texturas de nieve y audio proceden de los archivos PK2 de la instalación local de Srl proporcionada para este proyecto. La ilustración de portada se creó a partir de una vista del Movoi. El [logotipo](https://silkroadlatino.com/images/logo.png) y el gorro proceden de los [minijuegos de Navidad de Silkroad Latino](https://silkroadlatino.com/navidad/), que también sirven de referencia para la interfaz. Ambos se incluyen en el paquete para jugar sin conexión.

La conversión es opcional. Los recursos preparados están en `assets`. Para volver a generarlos con la misma versión del cliente, coloca el cliente en `Documents/Games/Srl` dentro de tu perfil y ejecuta desde la raíz del proyecto.

```powershell
python -m pip install pk2api==1.5.0 pillow numpy
python tools/catalogue.py
python tools/export.py
```

El catálogo abre Data, Map, Media y Music en modo de solo lectura. Vuelve a generar el catálogo si actualizas el cliente. Referencias técnicas de [PK2API](https://pypi.org/project/pk2api/) y [formatos de recursos](https://github.com/ferdoran/silkroad-docs/blob/main/docs/asset_formats.md). Las licencias de Three.js y de las fuentes están en `assets`.

# Chart.js

`chart.umd.min.js` y `LICENSE.md` son copias sin modificar del paquete npm
`chart.js` fijado en `package.json` y `package-lock.json`.
`LICENSE-kurkle-color` corresponde a `@kurkle/color`, incluido en el UMD.
El navegador puede
cargar `./assets/vendor/chart.js/chart.umd.min.js` desde un HTML de la raíz,
también si la web está publicada bajo `/Syntia/`. No necesita acceder a
`node_modules`. El archivo minificado de terceros queda fuera de ESLint y
Prettier.

## Actualizar la copia local

Desde la raíz del proyecto, sustituye `<versión>` por la versión exacta
acordada y ejecuta:

```bash
npm install --save-exact chart.js@<versión>
cp node_modules/chart.js/dist/chart.umd.min.js assets/vendor/chart.js/
cp node_modules/chart.js/LICENSE.md assets/vendor/chart.js/
cp node_modules/@kurkle/color/LICENSE assets/vendor/chart.js/LICENSE-kurkle-color
```

Revisa los cambios del manifiesto y del fichero de bloqueo, ejecuta
`npm run lint` y comprueba la carga en el navegador desde un servidor
estático, también bajo una ruta como `/Syntia/`. Incluye la distribución, sus
licencias y los dos archivos de npm en la misma actualización.

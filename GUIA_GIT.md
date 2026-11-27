# Preparar Git y GitHub

Extrae el ZIP y abre Git Bash dentro de la carpeta `posefinder` que contiene
`README.md`. Los archivos `.gitignore` y `.gitattributes` también deben copiarse.

## Si todavía no tienes un repositorio local

```bash
git init -b main
git add .
git commit -m "Crea estructura base de PoseFinder"
```

Si Git solicita tu identidad, configura tus propios datos antes del commit:

```bash
git config user.name "TU NOMBRE"
git config user.email "TU CORREO O CORREO NOREPLY DE GITHUB"
```

## Conectar un repositorio vacío de GitHub

Crea en GitHub un repositorio llamado `posefinder`. Déjalo vacío, sin crear
otro README ni licencia. Sustituye `TU_USUARIO` en estos comandos:

```bash
git remote add origin https://github.com/TU_USUARIO/posefinder.git
git push -u origin main
```

Este proyecto requiere un repositorio público para la entrega. No se crea una
cuenta, un repositorio remoto ni se configura autenticación automáticamente.

## Si ya clonaste un repositorio existente

Copia el contenido de `posefinder` a la raíz de tu clon, junto a su carpeta `.git`.
No crees un segundo repositorio dentro del primero. Después:

```bash
git status
git add .
git commit -m "Agrega estructura base de PoseFinder"
git push
```

Conserva el README o la licencia existente si ya contienen decisiones del equipo;
integra los cambios antes de sustituir esos archivos.

## Comprobación

```bash
git status
git remote -v
```

Las carpetas contienen README, notebooks o `.gitkeep` para que Git las conserve.
Todavía no crees la etiqueta `v1.0-final`: se usará en la versión final comprobada.

# Grimorio Local (Arcana Vault)

Aplicación web **100% local-first** en TypeScript estricto (`strict: true`, cero `any`) para ayudar a **Dungeon Masters (DM)** y **jugadores** a gestionar campañas de **Dungeons & Dragons (5e 2014 / 2024)** directamente desde el navegador, usando **IndexedDB** (NoSQL documental vía Dexie.js) y archivos **JSON portátiles validados con Zod**.

## Características principales (Fase 1)

- **100% Local / Sin servidor obligatorio:** Todos los datos residen en el navegador (`ArcanaVaultDB` en IndexedDB).
- **Modo Dungeon Master (DM):** Gestiona campaña, misiones, línea temporal, sesiones, entradas de enciclopedia (`@nombre`), inventario grupal y notas privadas `"Solo DM"`.
- **Exportación filtrada a JSON (`player_sync`):** Excluye automáticamente documentos, bloques, misiones, eventos, objetos y campos `dmNotes` / `dmPrivateNotes` marcados como `"Solo DM"`, validando el resultado con `PlayerSyncBundleSchema.strict()`.
- **Merge sin pérdida de datos (Modo Jugador):** Al importar un JSON actualizado del DM, las notas personales (`playerNotes`) y las fichas marcadas como personaje local (`isLocalPlayerCharacter: true`) permanecen intactas.
- **Retorno de personaje al DM (`player_character_return`):** Los jugadores pueden devolver su ficha y notas seleccionadas sin sobrescribir las notas secretas del DM.
- **Búsqueda global (`Ctrl+K` / `Cmd+K`)**, tema oscuro/claro/sistema sin FOUC y **Vista Previa como Jugador** para el DM.

## Requisitos

- Node.js (v18+ recomendado) y npm

## Comandos

```powershell
# Instalar dependencias
npm install

# Ejecutar en local (servidor de desarrollo Vite)
npm run dev

# Comprobación estricta de tipos TypeScript
npm run typecheck

# Ejecutar pruebas automatizadas (Vitest + fake-indexeddb)
npm test

# Compilar build de producción en dist/
npm run build
```

## Estructura del proyecto

```text
src/
├── domain/schemas.ts              # Esquemas Zod (schemaVersion: 1), tipos estrictos y utilidades D&D 5e/2024
├── db/database.ts                 # Base de datos NoSQL Dexie.js y operaciones CRUD tipadas
├── data/demoCampaign.ts           # Campaña demo "La Corona Quebrada de Phandalin" (5e 2024)
├── sync/jsonSyncEngine.ts         # Exportación filtrada, validación Zod y Merge transaccional ACID
├── sync/__tests__/                # Tests automatizados de filtrado DM, Merge y validación
├── components/                    # Vistas y modales accesibles (<dialog>, Ctrl+K, Import/Export)
├── App.tsx                        # Layout principal responsive y navegación
└── main.tsx                       # Punto de entrada React
```

Consulta [ARCHITECTURE.md](./ARCHITECTURE.md) para el diagrama de sincronización DM ↔ Jugador, el detalle de las colecciones NoSQL y el roadmap por fases.

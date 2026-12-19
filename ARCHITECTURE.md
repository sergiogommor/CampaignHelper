# Arquitectura de Grimorio Local (Arcana Vault)

Aplicación web **100% local-first** en TypeScript estricto (`strict: true`, cero `any`) para gestionar campañas de **Dungeons & Dragons (5e / 2024)** directamente en el navegador mediante una base de datos NoSQL documental (**IndexedDB + Dexie.js**) y paquetes **JSON portátiles validados con Zod**.

## Flujo de Datos DM ↔ Jugador

```mermaid
flowchart LR
  DM["Navegador del DM<br/>(IndexedDB · role: 'dm')"] -->|"Exportar player_sync<br/>(Filtra dm_only + Zod strict)"| PJ_JSON["campana-para-jugadores.json"]
  PJ_JSON -->|"Importar / Merge ACID<br/>(Protege playerNotes y PJ local)"| PL["Navegador del Jugador<br/>(IndexedDB · role: 'player')"]
  PL -->|"Exportar player_character_return"| RET_JSON["pj-retorno.json"]
  RET_JSON -->|"Merge conservando dmNotes"| DM
  DM -->|"Respaldo completo"| BK["respaldo-dm.json"]
```

## Colecciones NoSQL en `ArcanaVaultDB`

| Colección | Índices | Propósito | Política en `player_sync` |
| --- | --- | --- | --- |
| `campaigns` | `id, role, systemEdition, updatedAt` | Metadatos, sinopsis, notas compartidas, línea temporal, misiones, bolsa común, `dmPrivateNotes` | Filtra `timeline`, `quests`, `partyInventory` y elimina `dmPrivateNotes` |
| `sessions` | `id, campaignId, sessionNumber, visibility, updatedAt` | Diario de sesiones, hitos, botín, `dmNotes` | Excluye sesiones `dm_only` y elimina `dmNotes` |
| `lore` | `id, campaignId, category, visibility, *tags, updatedAt` | Enciclopedia con bloques modulares y menciones `@nombre` | Excluye documentos y bloques `dm_only`, elimina `dmNotes` |
| `characters` | `id, campaignId, kind, isLocalPlayerCharacter, visibility, updatedAt` | Hojas D&D 5e/2024 e inventario individual | Excluye fichas `dm_only`; en Merge jamás sobrescribe fichas con `isLocalPlayerCharacter: true` |
| `playerNotes` | `id, campaignId, linkedEntityId, *tags, pinned, updatedAt` | **Colección 100% local del jugador** | Nunca se toca ni sobrescribe al importar `player_sync` |
| `encounters` | `id, campaignId, status, visibility, updatedAt` | Preparada para Fase 3 (Combate e Iniciativa) | Reservada |
| `diceLogs` | `id, campaignId, createdAt` | Preparada para Fase 4 (Tirador de dados e historial) | Reservada |

## Roadmap del MVP por Fases

1. **Fase 1 (Implementada)**: Infraestructura local-first (React + Vite + Tailwind + TS estricto), base documental Dexie.js, esquemas Zod con `schemaVersion: 1`, motor de exportación filtrada + Merge sin pérdidas, búsqueda global (`Ctrl+K` / `Cmd+K`), panel de campaña, diario de sesiones, vista previa de enciclopedia, grupo básico y notas personales protegidas.
2. **Fase 2 (Implementada con el cuaderno `CampaignHelper`)**: Asistente guiado de creación de personajes (12 clases PHB 2024, **Blood Hunter** 5e/2024, 15 clases 3rd-party y personalizada; 10 especies PHB 2024 + **Warforged 2024 y 2014**; 16 trasfondos PHB 2024 con Dote de Origen; conjunto estándar, 27 puntos o `4d6`), hoja interactiva completa (tiradas rápidas `d20` normal/ventaja/desventaja, descansos, activación de *Crimson Rite*, condiciones, 18 habilidades, ranuras de conjuro, inventario y monedero), Bóveda Global **"Mis Personajes"** multi-campaña (clonar/mover) y exportación/importación portátil `standalone_character`.
3. **Fase 3**: Enciclopedia Wiki avanzada con autocompletado de enlaces internos `@nombre`, grafo de relaciones y edición enriquecida por bloques.
4. **Fase 4**: Gestor de combate e iniciativa (rondas, turnos, condiciones 5e/2024, concentración), tirador de dados avanzado (`1d20+5`, ventaja/desventaja, modo secreto DM) y empaquetado PWA offline con Service Worker.

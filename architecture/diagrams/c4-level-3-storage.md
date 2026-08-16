# C4 Level 3 — Storage Components

How a gesture in the file tree becomes a change on disk, and why nothing above
the driver knows which platform it is running on (ADR 024).

```mermaid
flowchart TB
  subgraph workbench["@xmled/workbench — the gesture"]
    explorer["FileExplorer<br/><i>context menu · prompt · drag</i>"]
    nodednd["useNodeDragAndDrop<br/><i>turns a drop into a MoveNodeIntent</i>"]
  end

  subgraph storage["@xmled/storage — the domain"]
    facade["StorageFacade<br/><i>openFolder · create · rename · move · remove</i>"]
    service["StorageService<br/><i>measures, announces, guards failures</i>"]
    rules["NodeService<br/><i>legal name? clobbering? into itself?</i>"]
  end

  subgraph drivers["@xmled/storage-drivers — the platforms"]
    node["NodeStorageDriver<br/><i>node:fs · /node subpath only</i>"]
    bridge["BridgeStorageDriver<br/><i>IPC to the main process</i>"]
    http["HttpStorageDriver<br/><i>documents of the account</i>"]
    memory["MemoryStorageDriver<br/><i>a Map</i>"]
  end

  port["FileSystemPort<br/><i>read · list · exists</i>"]
  consumers["editor · indexer · workspace"]
  logger["Logger<br/><i>measure · unsafe</i>"]

  explorer --> nodednd
  explorer -->|"intents"| facade
  nodednd -->|"MoveNodeIntent"| facade
  facade --> service
  service --> rules
  service --> logger
  service -->|"one operation"| node
  service --> bridge
  service --> http
  service --> memory

  consumers --> port
  port -.->|"DriverFileSystem, bound in config"| facade
```

## Who decides what

| Question                             | Answered by               |
| ------------------------------------ | ------------------------- |
| Is `my/file.xml` a usable name?      | `NodeService`             |
| Would this move destroy the subtree? | `NodeService`             |
| Where does the renamed node end up?  | `NodeService`             |
| Can this storage delete at all?      | the driver's capabilities |
| How is a folder actually created?    | the driver                |
| Which driver is it?                  | the host, once, at boot   |

## Rules the picture encodes

- The domain issues one operation per intent. It never composes a move out of a
  read, a write and a delete — a driver that can do it atomically should.
- A driver is asked what it can do before the workbench offers it. A read-only
  storage hides rename and delete rather than failing them.
- `FileSystemPort` is the narrow read half, served through the facade. Three
  domains keep depending on four methods and never learn a driver exists.
- The dashed arrow is the only one `config` draws; every other arrow is inside
  a package or a domain.

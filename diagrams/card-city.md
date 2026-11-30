# Card City

```mermaid
flowchart TD
  subgraph client [Browser or Mac app]
    Lobby[Lobby]
    BJ[Blackjack table]
    PK[Hold'em table]
    RL[Roulette table]
    Stats[D3 stats board]
  end

  subgraph engines [Pure game engines]
    Shoe[Shared shuffled shoe]
    BJEng[Blackjack rules]
    PKEng[Hand ranks and betting]
    CPU[CPU heuristic]
    Wheel[American wheel 1 in 38]
  end

  Vault[(localStorage wallet and history)]
  Electron[Electron shell serves the static export]

  Lobby --> BJ
  Lobby --> PK
  Lobby --> RL
  Lobby --> Stats
  BJ --> BJEng
  PK --> PKEng
  PKEng --> CPU
  BJEng --> Shoe
  PKEng --> Shoe
  RL --> Wheel
  BJEng --> Vault
  PKEng --> Vault
  Wheel --> Vault
  Vault --> Stats
  Electron --> Lobby
```

# Operação e recuperação

O processo Node escuta em loopback. Execute npm ci, npm run build e npm start. ATLAS_DATA seleciona a pasta do banco e PORT seleciona a porta de produção. Reserve espaço para o arquivo SQLite, WAL, anexos e backups integrais. A primeira inicialização de cada dia ou a verificação horária cria um snapshot em data/backups.

Baixe o backup consistente em Configurações e mantenha uma cópia em outro disco. Para recuperar, pare o servidor e execute `node scripts/restore.mjs caminho/atlas-backup.sqlite --confirmar` com o mesmo ATLAS_DATA. O script verifica integridade e versão, conserva uma cópia prévia do banco e usa um bloqueio exclusivo de instância durante a substituição. Para testar a recuperação isolada, use uma pasta ATLAS_DATA vazia existente. Reinicie o Atlas e reabra as páginas.

## Equipe de três pessoas

O modo individual usa loopback. No modo compartilhado, o administrador gera uma chave aleatória por pessoa. O cadastro contém o nome, o perfil e o hash da chave. Execute os comandos em uma máquina privada e entregue cada chave individualmente.

```sh
node scripts/user.mjs /caminho/privado/users.json Ana admin
node scripts/user.mjs /caminho/privado/users.json Bruno editor
node scripts/user.mjs /caminho/privado/users.json Clara reader
```

O administrador pode baixar o backup integral. Editores podem editar todo o workspace. Leitores consultam as páginas. O perfil vale para todo o workspace. Guarde o cadastro fora do repositório e faça backup dele separadamente. Para revogar acesso, remova a entrada do cadastro e reinicie o processo. A reinicialização encerra as sessões existentes.

Para testar em loopback, defina ATLAS_USERS como o caminho absoluto do cadastro e execute npm start. Cada pessoa entra com sua própria chave. O cookie HttpOnly expira em 24 horas. Para acesso privado via SSH, encaminhe a porta com `ssh -L 4173:127.0.0.1:4173 usuario@servidor`.

## VPS Linux com HTTPS

Configure o DNS do seu domínio e um proxy TLS na VPS. O Compose usa a rede do host Linux para que apenas o proxy precise receber conexões externas. O exemplo abaixo pressupõe Docker e um cadastro de usuários que o UID 1000 no contêiner consiga ler.

```sh
export ATLAS_ORIGIN=https://atlas.seudominio.com
export ATLAS_USERS_FILE=/caminho/privado/users.json
docker compose up -d --build
```

Exemplo de Caddyfile para o proxy executado no host:

```caddyfile
atlas.seudominio.com {
    reverse_proxy 127.0.0.1:4173
}
```

Substitua o domínio nos dois lugares. O proxy deve preservar Host e aceitar WebSocket e SSE. ATLAS_ORIGIN exige HTTPS e cadastro de usuários. O navegador recebe um cookie Secure. O volume atlas-data guarda banco, arquivos e snapshots. Ao atualizar, baixe um backup e preserve esse volume. Em uma instalação Node nativa, defina ATLAS_ORIGIN e ATLAS_USERS, execute o build e use um supervisor de processos para npm start.

O serviço Node e os perfis foram testados em loopback. O roteiro de publicação exige validação final no host de destino.

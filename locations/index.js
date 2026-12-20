const { ApolloServer } = require('@apollo/server');
const { startStandaloneServer } = require('@apollo/server/standalone');
const { buildSubgraphSchema } = require('@apollo/subgraph');
const { readFileSync } = require('fs');
const gql = require('graphql-tag');

const { locations } = require('./locations_data.json');
const typeDefs = gql(readFileSync('./locations.graphql', { encoding: 'utf-8' }));

const resolvers = {
  Query: {
    locations: () => locations,
    location: (_, { id }) => locations.find((loc) => loc.id === id),
  },
  Location: {
    __resolveReference: ({ id }) => locations.find((loc) => loc.id === id),
  },
};

const PORT = 4101;

async function main() {
  const server = new ApolloServer({
    schema: buildSubgraphSchema([{ typeDefs, resolvers }]),
  });
  const { url } = await startStandaloneServer(server, { listen: { port: PORT } });
  console.log(`Locations subgraph ready at ${url}`);
}

main();
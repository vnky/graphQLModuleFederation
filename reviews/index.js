const { ApolloServer } = require('@apollo/server');
const { startStandaloneServer } = require('@apollo/server/standalone');
const { buildSubgraphSchema } = require('@apollo/subgraph');
const { readFileSync } = require('fs');
const gql = require('graphql-tag');

const ReviewsAPI = require('./ReviewsApi');
const typeDefs = gql(readFileSync('./reviews.graphql', { encoding: 'utf-8' }));

const PORT = 4100;

async function main() {
  const server = new ApolloServer({
    schema: buildSubgraphSchema([
      {
        typeDefs,
        resolvers: {
          Query: {
            reviews: (_, __, { dataSources }) => dataSources.reviewsAPI.getAllReviews(),
            latestReviews: (_, __, { dataSources }) => dataSources.reviewsAPI.getLatestReviews(),
          },
          Location: {
            __resolveReference: (referencedLocation) => referencedLocation,
            overallRating: ({ id }, _, { dataSources }) =>
              dataSources.reviewsAPI.getOverallRatingForLocation(id),
            reviewsForLocation: ({ id }, _, { dataSources }) =>
              dataSources.reviewsAPI.getReviewsForLocation(id),
          },
          Review: {
            __resolveReference: ({ id }, _, { dataSources }) => {
              const review = dataSources.reviewsAPI.getAllReviews().find((r) => r.id === id);
              return review;
            },
            location: ({ locationId }) => ({ id: locationId }),
          },
          Mutation: {
            submitReview: (_, { locationReview }, { dataSources }) => {
              const newReview = dataSources.reviewsAPI.submitReviewForLocation(locationReview);
              return {
                code: 200,
                success: true,
                message: 'success',
                locationReview: newReview,
              };
            },
          },
        },
      },
    ]),
  });

  const { url } = await startStandaloneServer(server, {
    context: async () => ({
      dataSources: {
        reviewsAPI: new ReviewsAPI(),
      },
    }),
    listen: { port: PORT },
  });
  console.log(`Reviews subgraph ready at ${url}`);
}

main();
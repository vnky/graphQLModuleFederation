import Button from '../components/Button';
import LocationCard from '../components/LocationCard';
import ReviewCard from '../components/ReviewCard';
import {Error} from './Error';

import Spinner from '../components/Spinner';
import {
  Flex,
  Heading,
  SimpleGrid,
  Skeleton,
  Stack,
  Text,
  VStack
} from '@chakra-ui/react';
import {gql} from '@apollo/client';
import {useQuery} from '@apollo/client/react';
import {useNavigate} from 'react-router-dom';

export const GET_LATEST_REVIEWS_AND_LOCATIONS = gql`
  query GetLatestReviewsAndLocations {
    locations {
      id
      name
      description
      overallRating
      photo
      reviewsForLocation {
        id
        comment
        rating
      }
    }
    latestReviews {
      id
      comment
      rating
      location {
        id
        name
      }
    }
  }
`;
export default function HomePage() {
  const navigate = useNavigate();
  const {error, loading, data} = useQuery(GET_LATEST_REVIEWS_AND_LOCATIONS);
  if (error) return <Error error={error.message} />;
  return (
    <Stack direction="column" gap="12">
      <VStack direction="column" gap="2" py="10">
        <Heading size="2xl">Find yourself in a galaxy far, far away</Heading>
        <Text fontSize="2xl">
          Let&apos;s find the right place for you! Check out what other
          cosmonauts are saying.
        </Text>
      </VStack>
      <Stack direction="column" gap="4">
        <Flex align="center" justify="space-between" gap="4" flexWrap="wrap">
          <Heading as="h2" size="lg">
            Latest Reviews
          </Heading>
          <Button
            type="button"
            onClick={() => navigate('/reviews')}
            bg="#3F20BA"
            color="#FCFDFF"
            px="8"
            py="6"
            fontSize="lg"
            fontWeight="bold"
            borderRadius="md"
            minH="48px"
            display="inline-flex"
            alignItems="center"
            justifyContent="center"
            cursor="pointer"
            _hover={{bg: '#7156D9'}}
            _focusVisible={{bg: '#7156D9', outline: '2px solid #3F20BA'}}
          >
            All Reviews
          </Button>
        </Flex>
        <SimpleGrid columns={[1, null, 3]} gap={4}>
          {loading
            ? [...Array(3)].map((_, i) => (
                <Skeleton
                  borderRadius="8"
                  key={i}
                  height="200px"
                  isLoaded={!loading}
                />
              ))
            : data?.latestReviews.map(review => (
                <ReviewCard key={review.id} {...review} />
              ))}
        </SimpleGrid>
      </Stack>
      <Stack direction="column" gap="4">
        <Heading as="h2" size="lg">
          Locations
        </Heading>
        {loading ? (
          <Spinner />
        ) : (
          <SimpleGrid columns={[1, null, 2]} gap={4}>
            {data?.locations.map(location => (
              <LocationCard key={location.id} {...location} />
            ))}
          </SimpleGrid>
        )}
      </Stack>
    </Stack>
  );
}

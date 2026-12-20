import Button from '../components/Button';
import ReviewRating from '../components/ReviewRating';
import Spinner from '../components/Spinner';
import {Error} from './Error';
import {
  Flex,
  Heading,
  Stack,
  StackSeparator,
  Text
} from '@chakra-ui/react';
import {gql} from '@apollo/client';
import {useQuery} from '@apollo/client/react';
import {Link, useNavigate} from 'react-router-dom';

export const GET_ALL_REVIEWS = gql`
  query GetAllReviews {
    reviews {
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

const brandButtonProps = {
  bg: '#3F20BA',
  color: '#FCFDFF',
  px: '8',
  py: '6',
  fontSize: 'lg',
  fontWeight: 'bold',
  borderRadius: 'md',
  minH: '48px',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  cursor: 'pointer',
  _hover: {bg: '#7156D9'},
  _focusVisible: {bg: '#7156D9', outline: '2px solid #3F20BA'}
};

export default function AllReviews() {
  const navigate = useNavigate();
  const {loading, error, data} = useQuery(GET_ALL_REVIEWS);

  if (loading) {
    return (
      <Stack direction="column" px="12" gap="6" mb="12">
        <Flex justify="flex-start" width="100%" py="2">
          <Button type="button" onClick={() => navigate('/')} {...brandButtonProps}>
            Back
          </Button>
        </Flex>
        <Spinner />
      </Stack>
    );
  }

  if (error) {
    return (
      <Stack direction="column" px="12" gap="6" mb="12">
        <Flex justify="flex-start" width="100%" py="2">
          <Button type="button" onClick={() => navigate('/')} {...brandButtonProps}>
            Back
          </Button>
        </Flex>
        <Error error={error.message} />
      </Stack>
    );
  }

  const reviews = data?.reviews ?? [];

  return (
    <Stack direction="column" px="12" gap="6" mb="12">
      <Flex justify="flex-start" width="100%" py="2">
        <Button type="button" onClick={() => navigate('/')} {...brandButtonProps}>
          Back
        </Button>
      </Flex>
      <Heading as="h1" size="lg">
        All Reviews
      </Heading>
      <Stack
        direction="column"
        gap="4"
        separator={<StackSeparator borderColor="gray.200" />}
      >
        {reviews.length === 0 ? (
          <Text>No reviews yet</Text>
        ) : (
          reviews.map(({id, comment, rating, location}) => (
            <Stack direction="column" gap="2" key={id} py="6">
              <Heading as="h2" size="md">
                {location?.name ? (
                  <Text
                    as={Link}
                    to={`/location/${location.id}`}
                    color="#3F20BA"
                    _hover={{textDecoration: 'underline'}}
                  >
                    {location.name}
                  </Text>
                ) : (
                  'Unknown location'
                )}
              </Heading>
              <ReviewRating size={16} rating={rating ?? 0} />
              <Text py="1">{comment}</Text>
            </Stack>
          ))
        )}
      </Stack>
    </Stack>
  );
}
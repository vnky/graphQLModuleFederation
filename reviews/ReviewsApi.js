let { reviews } = require('./reviews_data.json');

class ReviewsAPI {
  getAllReviews() {
    return reviews;
  }

  getLatestReviews() {
    return reviews.slice(Math.max(reviews.length - 3, 0));
  }

  getReviewsForLocation(id) {
    return reviews.filter((r) => r.locationId === id);
  }

  getOverallRatingForLocation(id) {
    const ratings = reviews.filter((r) => r.locationId === id).map((r) => r.rating);
    if (ratings.length === 0) return 0;
    return ratings.reduce((a, b) => a + b, 0) / ratings.length;
  }

  submitReviewForLocation(review) {
    const newReview = { id: `rev-${reviews.length + 1}`, ...review };
    reviews = [...reviews, newReview];
    return newReview;
  }
}

module.exports = ReviewsAPI;
# Templated API Documentation

With the Templated API you can automate the generation of images, videos, and PDFs.\
This guide will help you get started integrating with our simple API.

## Getting Started

1. <a href={getSignUpPermalink()}>Sign up</a> for an account.

2. Create your template in our editor, import from Canva or select one from our Template Gallery.

   <iframe style="border: 0px; border-radius: 5px;" class="w-[500px] h-[415px] lg:!h-72" src="https://www.youtube.com/embed/WXH5XcbSLuA?si=zC7hB9aCxBPYXf89&&controls=1&autoplay=1&loop=1&rel=0" title="Templated Editor Demo Video" allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>

3. Get your API key in your dashboard in the <a href="https://app.templated.io/api-key" target="_blank" rel="noopener noreferrer">API Key</a> tab.

4. Make a call to generate a render (image, video, or PDF).

   ```js title="SAMPLE REQUEST" "TEMPLATE_ID" "API_KEY"
   fetch('https://api.templated.io/v1/render', {
      method: 'POST',
      body: JSON.stringify({
        template: TEMPLATE_ID,
        layers: {
          'text-1': {
            text: 'This is my text to be rendered',
            color: '#FF0000',
            background: '#0000FF',
          },
          'image-1': {
            image_url: 'https://picsum.photos/200/300.jpg',
          },
        },
      }),
      headers: {
        'Content-Type': 'application/json',
        'Authorization' : `Bearer ${API_KEY}`
      },
    });
   ```

5. Integrate our API to your workflow. \
Check the [Create a render](/docs/renders/create/) endpoint documentation for more details.

### Try it in Postman

Want to explore our API quickly? Check out our complete API collection in Postman where you can test all endpoints, see request examples, and get started faster.

<div class="not-content mt-4">
  <a href="https://god.gw.postman.com/run-collection/50230789-960e9f9f-e7b1-4097-ad87-cf35f9e746cc" target="_blank" rel="noopener noreferrer">
    <img src="https://run.pstmn.io/button.svg" alt="Run in Postman" style="height: 40px;"/>
  </a>
</div>